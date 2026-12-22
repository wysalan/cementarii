import type { H3Event } from "h3";
import { adminAuditLog } from "../db/schema";
import type { Tx } from "./entity";
import { LUNARIS_URL, R2_URL } from "#shared/sources/images";

/** 用到的 R2 binding 功能 */
type R2Object = { size: number; uploaded: Date; etag: string };
type R2Bucket = {
  head(key: string): Promise<R2Object | null>;
  get(key: string): Promise<(R2Object & { body: ReadableStream }) | null>;
  put(
    key: string,
    value: Uint8Array,
    options?: { httpMetadata?: { contentType?: string } },
  ): Promise<R2Object>;
};

export const MAX_ASSET_BYTES = 10 * 1024 * 1024;

export const bucketOf = (event: H3Event) => event.context.cloudflare.env.ASSET_BUCKET as R2Bucket;

/** 檔頭是 RIFF....WEBP */
export const isWebp = (bytes: Uint8Array) =>
  bytes.length > 12 &&
  new TextDecoder().decode(bytes.subarray(0, 4)) === "RIFF" &&
  new TextDecoder().decode(bytes.subarray(8, 12)) === "WEBP";

/**
 * R2 上是否已有這張圖。本機開發時 binding 是模擬的空 bucket，
 * 找不到時再確認對外網址，才不會把正式環境已有的圖都列成缺少
 */
export async function hasAsset(bucket: R2Bucket, target: string) {
  if (await bucket.head(`${target}.webp`)) return true;
  const res = await fetch(`${R2_URL}/${target}.webp`, { method: "HEAD" });
  return res.ok;
}

export function validateImage(bytes: Uint8Array) {
  if (bytes.length > MAX_ASSET_BYTES)
    throw createError({ statusCode: 400, message: "圖片不能超過 10 MB" });
  if (!isWebp(bytes)) throw createError({ statusCode: 400, message: "圖片要是 webp 格式" });
}

export async function downloadAsset(source: string) {
  const res = await fetch(`${LUNARIS_URL}/${source}.webp`);
  if (!res.ok || !res.headers.get("content-type")?.startsWith("image/"))
    throw createError({ statusCode: 502, message: `lunaris 沒有 ${source}（HTTP ${res.status}）` });
  return new Uint8Array(await res.arrayBuffer());
}

/** 寫入 R2 並留下修改紀錄。來源補圖不取代現有檔案。 */
export async function putAsset(
  event: H3Event,
  target: string,
  bytes: Uint8Array,
  origin: string,
  db: Tx = useAdminDb(event),
) {
  validateImage(bytes);
  const bucket = bucketOf(event);
  const key = `${target}.webp`;
  const before = await bucket.head(key);
  if (before && origin !== "upload") return { target, size: before.size, replaced: false };
  await bucket.put(key, bytes, { httpMetadata: { contentType: "image/webp" } });
  await db.insert(adminAuditLog).values({
    actor: event.context.admin?.email ?? "unknown",
    entity: "assets",
    entityId: target,
    action: before ? "update" : "create",
    before: before ? { size: before.size, etag: before.etag } : null,
    after: { origin, size: bytes.length },
  });
  return { target, size: bytes.length, replaced: !!before };
}
