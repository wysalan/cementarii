import { z } from "zod";
import { putAsset } from "../../../admin/assets";
import { ASSET_SOURCE, ASSET_TARGET } from "#shared/sources/assets";
import { LUNARIS_URL } from "#shared/sources/images";

const fromSource = z.object({
  target: z.string().regex(ASSET_TARGET, "圖片路徑格式不對"),
  source: z.string().regex(ASSET_SOURCE, "來源路徑格式不對"),
});

/**
 * 寫入一張圖片到 R2：
 * - JSON `{ target, source }`：從 lunaris 下載
 * - multipart `target`、`file`：上傳（webp）
 */
export default defineEventHandler(async (event) => {
  if (getHeader(event, "content-type")?.startsWith("multipart/form-data")) {
    const parts = (await readMultipartFormData(event)) ?? [];
    const target = parts.find((p) => p.name === "target")?.data.toString();
    const file = parts.find((p) => p.name === "file");
    if (!target || !ASSET_TARGET.test(target))
      throw createError({ statusCode: 400, message: "圖片路徑格式不對" });
    if (!file?.data.length) throw createError({ statusCode: 400, message: "沒有選擇檔案" });
    return putAsset(event, target, new Uint8Array(file.data), "upload");
  }

  const { target, source } = await readValidatedBody(event, fromSource.parse);
  const res = await fetch(`${LUNARIS_URL}/${source}.webp`);
  if (!res.ok || !res.headers.get("content-type")?.startsWith("image/"))
    throw createError({ statusCode: 502, message: `lunaris 沒有這張圖（HTTP ${res.status}）` });
  return putAsset(event, target, new Uint8Array(await res.arrayBuffer()), `lunaris:${source}`);
});
