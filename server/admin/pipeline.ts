import type { H3Event } from "h3";
import { adminAuditLog } from "../db/schema";
import { snapshotHash } from "#shared/admin/diff";
import type { MaterialDraft } from "#shared/admin/schemas";
import { checkDraft, checkFailed } from "./checks";
import type { AnyAdminEntity, Tx } from "./entity";
import { prepareImages, saveImages, type ImageRequests } from "./saveAssets.ts";
import { entityByName } from "./registry";

type Action = "create" | "update" | "restore" | "delete" | "publish" | "unpublish";

const actorOf = (event: H3Event) => event.context.admin?.email ?? "unknown";

/** zod 驗證失敗時回 400，附上各欄位的錯誤（路徑加上 prefix） */
function parseDraft(entity: AnyAdminEntity, data: unknown, prefix = "") {
  const result = entity.schema.safeParse(data);
  if (!result.success)
    throw createError({
      statusCode: 400,
      message: "資料格式錯誤",
      data: result.error.issues.map((i) => ({
        path: prefix + i.path.join("."),
        message: i.message,
      })),
    });
  return result.data;
}

/** 一併新增的資料：驗證後的 entity 與內容，錯誤路徑為 related.<順序>.<欄位> */
function parseRelated(related: { entity: string; data: unknown }[] = []) {
  return related.map((r, i) => {
    const entity = entityByName(r.entity);
    if (!entity) throw createError({ statusCode: 400, message: `沒有這種資料：${r.entity}` });
    return { entity, draft: parseDraft(entity, r.data, `related.${i}.`) };
  });
}

/** 鎖住主表那一列，並確認資料庫目前的整份資料與前端載入時相同 */
async function lockAndCheck(tx: Tx, entity: AnyAdminEntity, id: unknown, hash: string | undefined) {
  if (!(await entity.lock(tx, id))) throw createError({ statusCode: 404, message: "找不到資料" });
  const before = await entity.load(tx, id);
  if (!hash || (await snapshotHash(before)) !== hash)
    throw createError({ statusCode: 409, message: "資料已在別處修改，請重新載入" });
  return before;
}

async function writeAudit(
  tx: Tx,
  event: H3Event,
  entity: AnyAdminEntity,
  id: unknown,
  action: Action,
  before: unknown,
  after: unknown,
) {
  await tx.insert(adminAuditLog).values({
    actor: actorOf(event),
    entity: entity.name,
    entityId: String(id),
    action,
    before: before ?? null,
    after: after ?? null,
  });
}

/** 資料已經寫入，查詢要清除的路徑失敗時只留下紀錄，不讓前端誤以為沒有儲存 */
async function purgeAfterCommit(paths: () => Promise<string[]>) {
  try {
    await purgeApiCache(await paths());
  } catch (e) {
    console.error("清除前台快取失敗", e);
  }
}

/** 新增或更新整份資料：驗證表單與圖片 → 鎖定與比對 hash → 寫入資料、圖片及修改紀錄 → 清除快取 */
export async function saveEntity(
  event: H3Event,
  entity: AnyAdminEntity,
  id: unknown | undefined,
  body: {
    data: unknown;
    images?: ImageRequests;
    hash?: string;
    restoredFrom?: number;
    related?: { entity: string; data: unknown }[];
  },
) {
  const draft = parseDraft(entity, body.data);
  const related = parseRelated(body.related);
  const materials = related
    .filter((r) => r.entity.name === "materials")
    .map((r) => r.draft as MaterialDraft);
  const images = await prepareImages(event, entity.name, draft, materials, body.images);
  const db = useDb(event);
  // 已發布的資料要通過檢查才能儲存（警告不擋，回傳給前端提示）。
  // 是否已發布以資料庫為準，表單的 status 可能來自還原的舊紀錄；transaction 內會再比對一次 hash
  let warnings: unknown[] = [];
  const current = id === undefined ? undefined : await loadEntity(event, entity, id);
  if (current && current.hash !== body.hash)
    throw createError({ statusCode: 409, message: "資料已在別處修改，請重新載入" });
  if ((current?.data as { status?: string } | undefined)?.status === "published") {
    const issues = await checkDraft(event, entity, draft, materials, new Set(images.keys()));
    if (issues.some((i) => i.level === "error"))
      throw checkFailed(issues, "已發布的資料沒有通過檢查，不能儲存");
    warnings = issues;
  }
  // 更新前的關聯也要清（例如拿掉的素材，詳細頁的「使用者」清單）
  const pathsBefore = id === undefined ? [] : await entity.cachePaths(db, id);

  const savedId = await db.transaction(async (tx) => {
    for (const r of related) {
      const relatedId = r.entity.idOf(r.draft);
      if (await r.entity.lock(tx, relatedId))
        throw createError({
          statusCode: 409,
          message: `要一併新增的 ${r.entity.name} ${relatedId} 已經存在，請重新整理後再試`,
        });
      await r.entity.insert(tx, r.draft);
      await writeAudit(
        tx,
        event,
        r.entity,
        relatedId,
        "create",
        null,
        await r.entity.load(tx, relatedId),
      );
    }
    if (id === undefined) {
      const newId = entity.idOf(draft);
      if (await entity.lock(tx, newId))
        throw createError({ statusCode: 409, message: `ID ${newId} 已經存在` });
      await entity.insert(tx, draft);
      await writeAudit(tx, event, entity, newId, "create", null, await entity.load(tx, newId));
      await saveImages(event, tx, images);
      return newId;
    }
    if (entity.idOf(draft) !== id)
      throw createError({ statusCode: 400, message: "建立後不能修改 ID" });
    const before = await lockAndCheck(tx, entity, id, body.hash);
    await entity.update(tx, id, draft);
    const action = body.restoredFrom === undefined ? "update" : "restore";
    await writeAudit(tx, event, entity, id, action, before, await entity.load(tx, id));
    await saveImages(event, tx, images);
    return id;
  });

  await purgeAfterCommit(async () => {
    const paths = await Promise.all([
      entity.cachePaths(db, savedId),
      ...related.map((r) => r.entity.cachePaths(db, r.entity.idOf(r.draft))),
    ]);
    return [...new Set([...pathsBefore, ...paths.flat()])];
  });
  return { ...(await loadEntity(event, entity, savedId)), warnings };
}

/** 發布或改回草稿；發布前要通過檢查，只有警告時要 confirm 才發布 */
export async function setEntityStatus(
  event: H3Event,
  entity: AnyAdminEntity,
  id: unknown,
  status: "draft" | "published",
  hash: string,
  confirm = false,
) {
  if (!entity.setStatus) throw createError({ statusCode: 404, message: "這種資料沒有發布狀態" });
  const db = useDb(event);
  if (status === "published") {
    // 檢查的是目前儲存的內容；之後在 transaction 內再比對一次 hash，確保發布的就是檢查過的
    const current = await loadEntity(event, entity, id);
    if (current.hash !== hash)
      throw createError({ statusCode: 409, message: "資料已在別處修改，請重新載入" });
    const issues = await checkDraft(event, entity, current.data);
    if (issues.some((i) => i.level === "error") || (issues.length && !confirm))
      throw checkFailed(issues, "發布前檢查沒有通過");
  }
  await db.transaction(async (tx) => {
    const before = await lockAndCheck(tx, entity, id, hash);
    await entity.setStatus!(tx, id, status);
    const action = status === "published" ? "publish" : "unpublish";
    await writeAudit(tx, event, entity, id, action, before, await entity.load(tx, id));
  });
  await purgeAfterCommit(() => entity.cachePaths(db, id));
  return loadEntity(event, entity, id);
}

/** 刪除：確認沒有被引用後才刪除，並留下修改紀錄 */
export async function deleteEntity(
  event: H3Event,
  entity: AnyAdminEntity,
  id: unknown,
  hash: string,
) {
  const db = useDb(event);
  // 刪除前先算好要清的快取（刪除後就查不到關聯了）
  const paths = await entity.cachePaths(db, id);
  await db.transaction(async (tx) => {
    const before = await lockAndCheck(tx, entity, id, hash);
    const refs = await entity.references(tx, id);
    if (refs.length)
      throw createError({ statusCode: 409, message: "還有資料引用，不能刪除", data: refs });
    await entity.remove(tx, id);
    await writeAudit(tx, event, entity, id, "delete", before, null);
  });
  await purgeApiCache(paths);
}

/** 取得整份資料與 hash */
export async function loadEntity(event: H3Event, entity: AnyAdminEntity, id: unknown) {
  const data = await entity.load(useDb(event), id);
  if (data === undefined) throw createError({ statusCode: 404, message: "找不到資料" });
  return { data, hash: await snapshotHash(data) };
}
