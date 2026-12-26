import { z } from "zod";
import { isEntityKind, SOURCE_ADAPTERS } from "#shared/sources/adapters";

const query = z.object({
  entity: z.string().refine(isEntityKind, "未知的資料類別"),
  q: z.string().trim().min(1),
});

/** 各來源的候選項目；單一來源失敗不影響其他來源 */
export default defineEventHandler(async (event) => {
  const { entity, q } = await getValidatedQuery(event, query.parse);
  const adapters = SOURCE_ADAPTERS.filter((a) => a.search[entity]);
  const results = await Promise.allSettled(adapters.map((a) => a.search[entity]!(q)));
  return Object.fromEntries(
    adapters.map((a, i) => {
      const r = results[i]!;
      return [
        a.id,
        r.status === "fulfilled"
          ? { ok: true, items: r.value }
          : { ok: false, error: String(r.reason) },
      ];
    }),
  );
});
