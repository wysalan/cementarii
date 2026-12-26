import type { z } from "zod";
import type { Db } from "../db/client";
import type { ListQuery } from "#shared/admin/schemas";

/** transaction 內外都能用的資料庫連線 */
export type Tx = Db | Parameters<Parameters<Db["transaction"]>[0]>[0];

/** 刪除前找到的引用，例如「角色 hu-tao 的素材消耗」 */
export type Reference = { label: string; to?: string };

/**
 * 後台的一種資料（素材、版本、角色…）
 * - 以「整份」為單位：load 組出主表加所有子表，save 在同一個 transaction 寫回
 * - TId 是主鍵型別，TDraft 是表單的資料結構
 */
export interface AdminEntity<TId extends string | number, TDraft, TListItem> {
  name: string;
  schema: z.ZodType<TDraft>;
  /** 網址上的 ID 轉成主鍵；不合法時回傳 undefined（當成找不到） */
  parseId(raw: string): TId | undefined;
  idOf(draft: TDraft): TId;
  list(db: Tx, query: ListQuery): Promise<{ items: TListItem[]; total: number }>;
  load(db: Tx, id: TId): Promise<TDraft | undefined>;
  /** SELECT … FOR UPDATE 主表那一列，回傳是否存在 */
  lock(tx: Tx, id: TId): Promise<boolean>;
  insert(tx: Tx, draft: TDraft): Promise<void>;
  update(tx: Tx, id: TId, draft: TDraft): Promise<void>;
  /** 還被引用、不能刪除的原因；沒有就回傳空陣列 */
  references(tx: Tx, id: TId): Promise<Reference[]>;
  remove(tx: Tx, id: TId): Promise<void>;
  /** 有發布狀態的資料（角色、武器、聖遺物）才有 */
  setStatus?(tx: Tx, id: TId, status: "draft" | "published"): Promise<void>;
  /** 這筆資料變動後要清除的前台 API 快取路徑 */
  cachePaths(db: Tx, id: TId): Promise<string[]>;
}

// oxlint-disable-next-line typescript/no-explicit-any
export type AnyAdminEntity = AdminEntity<any, any, any>;
