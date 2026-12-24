import { z } from "zod";
import { versionDraft, materialDraft, characterDraft } from "#shared/admin/schemas";
import { fetchChangelog, releaseIds, resolveRelease } from "#shared/sources/releases";
import { slugify } from "#shared/sources/text";
import { fetchContext, yattaAdapter, yattaListItem, slugOf } from "#shared/sources/adapters";
import { existingEntries, findRelease, isSkippedWeapon } from "../../admin/changelog";
import { versionDates } from "../../admin/versionDates";
import { saveEntity } from "../../admin/pipeline";
import { entityByName } from "../../admin/registry";

const input = versionDraft.pick({ version: true }).extend({
  kind: z.enum(["characters", "materials", "weapons", "artifacts"]),
  ref: z.string().regex(/^\d+(?:-[a-z]+)?$/),
  slug: characterDraft.shape.slug.optional(),
  category: materialDraft.shape.category.optional(),
});

// 每次請求只建立一筆，沿用後台的驗證、交易及修改紀錄，失敗可逐筆重試。
export default defineEventHandler(async (event) => {
  const { version, kind, ref, slug, category } = await readValidatedBody(event, input.parse);
  const db = useDb(event);
  const existing = (await existingEntries(db, kind, [ref])).get(ref);
  if (existing) return { id: existing, created: false, notes: [] as string[] };
  const versions = await versionDates(db);
  if (!versions.some((v) => v.version === version))
    throw createError({ statusCode: 400, message: "請先新增遊戲版本" });
  const log = await fetchChangelog(version);
  const entry = findRelease(log, version);
  if (!releaseIds(entry, kind).includes(ref))
    throw createError({ statusCode: 400, message: "這個項目不在所選版本中" });
  const resolved = await resolveRelease(log, kind, ref).catch(() => undefined);
  if (resolved !== version)
    throw createError({
      statusCode: 400,
      message: resolved
        ? `實裝版本為 ${resolved}，請改用該版本。`
        : "版本紀錄有歧義，請從編輯頁手動確認。",
    });
  if (kind === "weapons") {
    const item = await yattaListItem(kind, ref).catch((e: Error) => {
      throw createError({ statusCode: 502, message: e.message });
    });
    if (isSkippedWeapon(ref, item))
      throw createError({ statusCode: 400, message: "武器外觀與任務中途的武器不收錄" });
  }
  const ctx = fetchContext({ yatta: ref }, undefined, async () => versions);
  const draft = await yattaAdapter.fetch[kind]!(ref, ctx).catch((e: Error) => {
    throw createError({ statusCode: 502, message: e.message });
  });
  if (String(kind === "characters" ? draft.gameId : draft.id) !== ref.split("-")[0])
    throw createError({ statusCode: 502, message: "來源回傳的 ID 與所選項目不符" });
  if (kind !== "materials" && !draft.slug && !slug) {
    const route = (await yattaListItem(kind, ref).catch(() => undefined))?.route;
    if (route) draft.slug = kind === "characters" ? slugOf(route) : slugify(route);
    if (!draft.slug) throw createError({ statusCode: 400, message: "請補填網址代稱（slug）" });
  }
  if (kind === "materials" && !draft.category && !category)
    throw createError({ statusCode: 400, message: "請確認素材分類，或取消勾選此項" });
  if (kind === "characters") {
    const char = characterDraft.safeParse({
      ...draft,
      slug: slug ?? draft.slug,
      sourceRefs: {},
      status: "draft",
      releasedIn: version,
    });
    if (!char.success)
      throw createError({
        statusCode: 400,
        message: "角色資料格式錯誤",
        data: char.error.issues.map((i) => ({ path: i.path.join("."), message: i.message })),
      });
    for (const outfit of char.data.outfits) if (outfit.isDefault) outfit.releasedIn = version;
    draft.outfits = char.data.outfits;
  }
  const entity = entityByName(kind)!;
  const data = {
    ...draft,
    sourceRefs: {},
    releasedIn: version,
    status: "draft",
    slug: slug ?? draft.slug,
    category: category ?? draft.category,
  };
  const result = await saveEntity(event, entity, undefined, { data });
  return { id: String(entity.idOf(result.data)), created: true, notes: draft.$notes ?? [] };
});
