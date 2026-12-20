import type { H3Event } from "h3";
import { adminAuditLog } from "../db/schema";
import { snapshotHash } from "#shared/admin/diff";
import type { AnyAdminEntity, Tx } from "./entity";

type Action = "create" | "update" | "restore" | "delete" | "publish" | "unpublish";

const actorOf = (event: H3Event) => event.context.admin?.email ?? "unknown";

/** zod 驗證失敗時回 400，附上各欄位的錯誤 */
function parseDraft(entity: AnyAdminEntity, data: unknown) {
  const result = entity.schema.safeParse(data);
  if (!result.success)
    throw createError({
      statusCode: 400,
      message: "資料格式錯誤",
      data: result.error.issues.map((i) => ({ path: i.path.join("."), message: i.message })),
    });
  return result.data;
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

/** 新增或更新整份資料：驗證 → 鎖定與比對 hash → 寫入 → 修改紀錄 → 清除快取 */
export async function saveEntity(
  event: H3Event,
  entity: AnyAdminEntity,
  id: unknown | undefined,
  body: { data: unknown; hash?: string; restoredFrom?: number },
) {
  const draft = parseDraft(entity, body.data);
  const db = useAdminDb(event);
  // 更新前的關聯也要清（例如拿掉的素材，詳細頁的「使用者」清單）
  const pathsBefore = id === undefined ? [] : await entity.cachePaths(db, id);

  const savedId = await db.transaction(async (tx) => {
    if (id === undefined) {
      const newId = entity.idOf(draft);
      if (await entity.lock(tx, newId))
        throw createError({ statusCode: 409, message: `ID ${newId} 已經存在` });
      await entity.insert(tx, draft);
      await writeAudit(tx, event, entity, newId, "create", null, await entity.load(tx, newId));
      return newId;
    }
    if (entity.idOf(draft) !== id)
      throw createError({ statusCode: 400, message: "建立後不能修改 ID" });
    const before = await lockAndCheck(tx, entity, id, body.hash);
    await entity.update(tx, id, draft);
    const action = body.restoredFrom === undefined ? "update" : "restore";
    await writeAudit(tx, event, entity, id, action, before, await entity.load(tx, id));
    return id;
  });

  const paths = await entity.cachePaths(db, savedId);
  await purgeApiCache([...new Set([...pathsBefore, ...paths])]);
  return loadEntity(event, entity, savedId);
}

/** 發布或改回草稿 */
export async function setEntityStatus(
  event: H3Event,
  entity: AnyAdminEntity,
  id: unknown,
  status: "draft" | "published",
  hash: string,
) {
  if (!entity.setStatus) throw createError({ statusCode: 404, message: "這種資料沒有發布狀態" });
  const db = useAdminDb(event);
  await db.transaction(async (tx) => {
    const before = await lockAndCheck(tx, entity, id, hash);
    await entity.setStatus!(tx, id, status);
    const action = status === "published" ? "publish" : "unpublish";
    await writeAudit(tx, event, entity, id, action, before, await entity.load(tx, id));
  });
  await purgeApiCache(await entity.cachePaths(db, id));
  return loadEntity(event, entity, id);
}

/** 刪除：確認沒有被引用後才刪除，並留下修改紀錄 */
export async function deleteEntity(
  event: H3Event,
  entity: AnyAdminEntity,
  id: unknown,
  hash: string,
) {
  const db = useAdminDb(event);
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
  const data = await entity.load(useAdminDb(event), id);
  if (data === undefined) throw createError({ statusCode: 404, message: "找不到資料" });
  return { data, hash: await snapshotHash(data) };
}
