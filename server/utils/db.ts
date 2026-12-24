import type { H3Event } from "h3";
import { createDb, type Db } from "../db/client";
import * as tables from "../db/schema";

/**
 * 資料庫連線：Hyperdrive 不快取查詢結果，後台儲存後馬上讀取才不會拿到舊資料。
 * 前台 API 已經有自己的快取（API_CACHE），也用這個連線，否則清除快取後可能把 Hyperdrive 的舊結果再存回去
 */
export function useDb(event: H3Event): Db {
  if (event.context.db) return event.context.db;

  const { HYPERDRIVE_NOCACHE } = event.context.cloudflare.env;
  const db = createDb(HYPERDRIVE_NOCACHE.connectionString);
  event.context.db = db;
  return db;
}

export { tables };

declare module "h3" {
  interface H3EventContext {
    db?: Db;
  }
}
