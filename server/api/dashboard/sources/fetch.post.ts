import { addRelease } from "../../../admin/releases";
import { z } from "zod";
import { versionDates } from "../../../admin/versionDates";
import { fetchContext, isEntityKind, SOURCE_ADAPTERS } from "#shared/sources/adapters";

const body = z.object({
  entity: z.string().refine(isEntityKind, "未知的資料類別"),
  // 各來源的 ID（sourceRefs）；沒有給的來源不擷取
  refs: z.record(z.string(), z.union([z.string(), z.number()]).transform(String)),
  // 角色的 slug（旅行者依 slug 決定元素）
  slug: z.string().optional(),
});

/** 依 sourceRefs 向各來源擷取，回傳和表單相同結構的部分資料；單一來源失敗不影響其他來源 */
export default defineEventHandler(async (event) => {
  const { entity, refs, slug } = await readValidatedBody(event, body.parse);
  const adapters = SOURCE_ADAPTERS.filter((a) => a.fetch[entity] && refs[a.id] !== undefined);
  if (!adapters.length) throw createError({ statusCode: 400, message: "沒有可以擷取的來源" });
  let versions: ReturnType<typeof versionDates> | undefined;
  const ctx = fetchContext(refs, slug, () => (versions ??= versionDates(useAdminDb(event))));
  const results = await Promise.allSettled(
    adapters.map(async (a) => {
      const ref = refs[a.id]!;
      const draft = await a.fetch[entity]!(ref, ctx);
      if (a.id === "yatta" && entity !== "characters") await addRelease(draft, entity, ref, ctx);
      return draft;
    }),
  );
  return Object.fromEntries(
    adapters.map((a, i) => {
      const r = results[i]!;
      return [
        a.id,
        r.status === "fulfilled"
          ? (({ $notes, ...draft }) => ({ ok: true, draft, notes: $notes ?? [] }))(r.value)
          : { ok: false, error: r.reason instanceof Error ? r.reason.message : String(r.reason) },
      ];
    }),
  );
});
