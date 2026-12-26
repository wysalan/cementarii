import type { H3Event } from "h3";
import type { CachedEventHandlerOptions } from "nitropack/types";

/** Nitro 會刪掉 key 裡英數與底線以外的字元，`hu-tao` 與 `hutao` 會變成同一個 key；交給 Nitro 之前把這些字元換成 `_字碼_` */
export const escapeCacheKey = (key: string) =>
  key.replace(/[^a-zA-Z0-9]/g, (c) => `_${c.codePointAt(0)}_`);

// 明確寫出來，清除快取時才能組出相同的 storage key
const CACHE_BASE = "/cache";
const CACHE_GROUP = "nitro/handlers";
const CACHE_NAME = "api";

/** 前台 API 的快取 key：只用路徑與語系 */
export const apiCacheKey = (path: string, locale: string) => escapeCacheKey(`${path}:${locale}`);

export const API_CACHE = {
  base: CACHE_BASE,
  group: CACHE_GROUP,
  name: CACHE_NAME,
  maxAge: 60 * 60,
  swr: true,
  // 預設的 key 是完整網址的 hash，任意 query 都會多一筆快取；只用路徑與語系
  getKey: async (event: H3Event) => apiCacheKey(event.path.split("?")[0]!, await getLocale(event)),
} satisfies CachedEventHandlerOptions;

/** Nitro 存放這筆快取時使用的 storage key（Nitro 會再刪掉 key 裡英數與底線以外的字元） */
export const apiCacheStorageKey = (path: string, locale: string) =>
  `${CACHE_BASE}:${CACHE_GROUP}:${CACHE_NAME}:${apiCacheKey(path, locale).replace(/\W/g, "")}.json`;

/** 網站提供的語系（nuxt.config.ts 的 i18n.locales）。常用素材會牽涉數百個路徑，全部語系都清會超過 KV 單次請求的操作上限 */
const PURGED_LOCALES = ["zh-TW"];

/**
 * 清除前台 API 的快取，例如 `purgeApiCache(["/api/character", "/api/character/hu-tao"])`。
 * 呼叫時資料已經寫入，所以失敗只留下紀錄，不丟出錯誤
 */
export async function purgeApiCache(paths: string[]) {
  const storage = useStorage();
  const keys = paths.flatMap((path) =>
    PURGED_LOCALES.map((locale) => apiCacheStorageKey(path, locale)),
  );
  const results = await Promise.allSettled(keys.map((key) => storage.removeItem(key)));
  const failed = results.filter((r) => r.status === "rejected");
  if (failed.length) console.error(`有 ${failed.length} 筆前台快取沒有清除`, failed[0]!.reason);
}
