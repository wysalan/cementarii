import type { H3Event } from "h3";
import { createDb, type Db } from "../db/client";
import * as tables from "../db/schema";

export function useDb(event: H3Event): Db {
  if (event.context.db) return event.context.db;

  const { HYPERDRIVE } = event.context.cloudflare.env;
  const db = createDb(HYPERDRIVE.connectionString);
  event.context.db = db;
  return db;
}

/** 後台用的連線：Hyperdrive 不快取查詢結果，儲存後馬上讀取才不會拿到舊資料 */
export function useAdminDb(event: H3Event): Db {
  if (event.context.adminDb) return event.context.adminDb;

  const { HYPERDRIVE_NOCACHE } = event.context.cloudflare.env;
  const db = createDb(HYPERDRIVE_NOCACHE.connectionString);
  event.context.adminDb = db;
  return db;
}

export { tables };

declare module "h3" {
  interface H3EventContext {
    db?: Db;
    adminDb?: Db;
  }
}
