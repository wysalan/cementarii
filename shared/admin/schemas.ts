// 後台表單的資料結構：前端的 UForm 與後端 API 共用同一份驗證
import { z } from "zod";

// 驗證錯誤會直接顯示在表單上，改用繁體中文的訊息
z.config(z.locales.zhTW());

/** 後台目前可編輯的語系；其他語系的資料保持不動 */
export const EDITABLE_LOCALES = ["zh-TW"] as const;

export const sourceRefsSchema = z.object({
  yatta: z.union([z.number(), z.string()]).optional(),
  hoyowiki: z.string().optional(),
});

/** 遊戲版本（主鍵 version 建立後不能修改） */
export const versionDraft = z.object({
  version: z.string().regex(/^\d+\.\d+$/, "格式為「大版本.小版本」，例如 6.4"),
  releasedOn: z.iso.date("格式為 YYYY-MM-DD").nullable(),
});
export type VersionDraft = z.infer<typeof versionDraft>;

/** 素材分類（資料庫的 category 是文字欄位，後台只開放這些值） */
export const MATERIAL_CATEGORIES = {
  AVATAR_MATERIAL: "培養素材",
  EXCHANGE: "區域特產與一般素材",
  CONSUME: "消耗品與祈願道具",
  EXP_FRUIT: "角色經驗素材",
  ADSORBATE: "貨幣",
} as const;

/** 素材（主鍵 id 是遊戲內部 ID，建立後不能修改） */
export const materialDraft = z.object({
  id: z.number().int().positive(),
  category: z.enum(Object.keys(MATERIAL_CATEGORIES) as [keyof typeof MATERIAL_CATEGORIES]),
  rarity: z.number().int().min(1).max(5),
  icon: z.string().trim().min(1, "必填"),
  sourceRefs: sourceRefsSchema,
  i18n: z.object({
    "zh-TW": z.object({
      name: z.string().trim().min(1, "必填"),
      typeText: z.string().nullable(),
      description: z.string().nullable(),
      sources: z.array(z.string().trim().min(1)).nullable(), // NULL：沒有資料；[]：沒有一般取得方式
    }),
  }),
});
export type MaterialDraft = z.infer<typeof materialDraft>;

/** 列表查詢 */
export const listQuery = z.object({
  q: z.string().trim().optional(),
  category: z.string().optional(),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(200).default(50),
});
export type ListQuery = z.infer<typeof listQuery>;

/** 儲存與刪除的 request body；hash 是載入時的整份資料 hash，用來確認資料沒有在別處被修改 */
export const saveBody = z.object({
  data: z.unknown(),
  hash: z.string().optional(),
  restoredFrom: z.number().int().optional(), // 從修改紀錄還原時，該筆紀錄的 ID
});
export const deleteBody = z.object({ hash: z.string() });
