import { z } from "zod";
import { isEntityKind, SOURCE_ADAPTERS } from "#shared/sources/adapters";

const body = z.object({
  entity: z.string().refine(isEntityKind, "未知的資料類別"),
  // 各來源的 ID（sourceRefs）；沒有給的來源不擷取
  refs: z.record(z.string(), z.union([z.string(), z.number()]).transform(String)),
});

/** 依 sourceRefs 向各來源擷取，回傳和表單相同結構的部分資料；單一來源失敗不影響其他來源 */
export default defineEventHandler(async (event) => {
  const { entity, refs } = await readValidatedBody(event, body.parse);
  const adapters = SOURCE_ADAPTERS.filter((a) => a.fetch[entity] && refs[a.id] !== undefined);
  if (!adapters.length) throw createError({ statusCode: 400, message: "沒有可以擷取的來源" });
  const results = await Promise.allSettled(adapters.map((a) => a.fetch[entity]!(refs[a.id]!)));
  return Object.fromEntries(
    adapters.map((a, i) => {
      const r = results[i]!;
      return [
        a.id,
        r.status === "fulfilled"
          ? { ok: true, draft: r.value }
          : { ok: false, error: String(r.reason) },
      ];
    }),
  );
});
