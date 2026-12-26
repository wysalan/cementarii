import { z } from "zod";
import { bucketOf, hasAsset } from "../../../admin/assets";
import { ASSET_TARGET } from "#shared/sources/assets";

const body = z.object({ targets: z.array(z.string().regex(ASSET_TARGET)).max(300) });

/** 列出 R2 還沒有的圖片 */
export default defineEventHandler(async (event) => {
  const { targets } = await readValidatedBody(event, body.parse);
  const bucket = bucketOf(event);
  const unique = [...new Set(targets)];
  const missing: string[] = [];
  // 每次 8 個平行確認
  for (let i = 0; i < unique.length; i += 8) {
    const batch = unique.slice(i, i + 8);
    const found = await Promise.all(batch.map((t) => hasAsset(bucket, t)));
    missing.push(...batch.filter((_, j) => !found[j]));
  }
  return { missing };
});
