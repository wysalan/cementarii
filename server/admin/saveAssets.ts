import type { H3Event } from "h3";
import { saveBody, type MaterialDraft } from "#shared/admin/schemas";
import { ASSET_SOURCE, draftAssets } from "#shared/sources/assets";
import { bucketOf, downloadAsset, hasAsset, putAsset, validateImage } from "./assets";
import type { Tx } from "./entity";

export type ImageRequests = Map<string, Uint8Array | "lunaris">;

/** 沒有待存圖片時沿用 JSON。multipart 的每個圖片欄位以 R2 目標路徑命名。 */
export async function readSaveBody(event: H3Event) {
  if (!getHeader(event, "content-type")?.startsWith("multipart/form-data"))
    return readValidatedBody(event, saveBody.parse);

  const parts = (await readMultipartFormData(event)) ?? [];
  const images: ImageRequests = new Map();
  let input: unknown;
  for (const part of parts) {
    if (part.name === "draft") {
      if (part.filename || input !== undefined)
        throw createError({ statusCode: 400, message: "表單欄位格式錯誤或重複" });
      try {
        input = JSON.parse(part.data.toString());
      } catch {
        throw createError({ statusCode: 400, message: "無法讀取表單" });
      }
      continue;
    }
    if (
      !part.name ||
      images.has(part.name) ||
      (!part.filename && part.data.toString() !== "lunaris")
    )
      throw createError({ statusCode: 400, message: "圖片欄位格式錯誤或重複" });
    images.set(part.name, part.filename ? part.data : "lunaris");
  }
  const parsed = saveBody.safeParse(input);
  if (!parsed.success) throw createError({ statusCode: 400, message: "表單格式錯誤" });
  return { ...parsed.data, images };
}

/** 驗證所有圖片並在交易前完成下載。任何一張無效都不寫入。 */
export async function prepareImages(
  event: H3Event,
  entity: string,
  draft: unknown,
  related: MaterialDraft[],
  requests?: ImageRequests,
) {
  const ready = new Map<string, { bytes: Uint8Array; origin: string }>();
  if (!requests?.size) return ready;
  const sources = new Map(draftAssets(entity, draft, related).map((a) => [a.target, a.source]));
  for (const [target, value] of requests) {
    const source = sources.get(target);
    if (!source || !ASSET_SOURCE.test(source))
      throw createError({ statusCode: 400, message: `表單沒有使用這張圖片：${target}` });
    if (value === "lunaris" && (await hasAsset(bucketOf(event), target))) continue;
    const bytes = value === "lunaris" ? await downloadAsset(source) : value;
    validateImage(bytes);
    ready.set(target, { bytes, origin: value === "lunaris" ? `lunaris:${source}` : "upload" });
  }
  return ready;
}

export async function saveImages(
  event: H3Event,
  tx: Tx,
  images: Awaited<ReturnType<typeof prepareImages>>,
) {
  for (const [target, { bytes, origin }] of images)
    await putAsset(event, target, bytes, origin, tx);
}
