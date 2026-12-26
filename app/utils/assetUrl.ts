import { storageConfig } from "../site.config";

/** 資料圖片的網址。加上資料的更新時間，後台換圖後網址跟著變，不會再看到 CDN 或瀏覽器快取的舊圖 */
export const assetUrl = (path: string, updatedAt?: string | number) =>
  `${storageConfig.baseUrl}/${path}.webp${updatedAt ? `?v=${new Date(updatedAt).getTime()}` : ""}`;
