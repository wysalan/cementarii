import { bucketOf } from "../../../admin/assets";
import { ASSET_TARGET } from "#shared/sources/assets";

/** 直接從 R2 讀圖，本機開發時用來顯示剛寫入模擬 R2 的圖片 */
export default defineEventHandler(async (event) => {
  const target = getRouterParam(event, "path") ?? "";
  if (!ASSET_TARGET.test(target)) throw createError({ statusCode: 404 });
  const obj = await bucketOf(event).get(`${target}.webp`);
  if (!obj) throw createError({ statusCode: 404 });
  setHeader(event, "content-type", "image/webp");
  setHeader(event, "cache-control", "no-store");
  return obj.body;
});
