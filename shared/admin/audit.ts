import { z } from "zod";

export const auditEntities = {
  characters: "角色",
  weapons: "武器",
  artifacts: "聖遺物",
  materials: "素材",
  versions: "遊戲版本",
  assets: "圖片",
};
export const auditActions = {
  create: "新增",
  update: "修改",
  delete: "刪除",
  publish: "發布",
  unpublish: "取消發布",
  restore: "還原",
};
export type AuditSummary = {
  id: number;
  at: string;
  actor: string;
  entity: string;
  entityId: string;
  action: keyof typeof auditActions;
};
export type AuditEntry = AuditSummary & { before: unknown; after: unknown };
export const auditTime = (at: string) =>
  new Date(at).toLocaleString("zh-TW", { timeZone: "Asia/Taipei", hour12: false });

export const auditQuery = z
  .object({
    entity: z.string().optional(),
    action: z
      .enum(
        Object.keys(auditActions) as [keyof typeof auditActions, ...(keyof typeof auditActions)[]],
      )
      .optional(),
    actor: z.string().trim().optional(),
    id: z.string().optional(),
    logId: z.coerce.number().int().positive().optional(),
    from: z.iso.date().optional(),
    to: z.iso.date().optional(),
    summary: z.enum(["0", "1"]).optional(),
    limit: z.coerce.number().int().min(1).max(200).default(50),
    offset: z.coerce.number().int().nonnegative().default(0),
  })
  .refine(({ from, to }) => !from || !to || from <= to, {
    message: "開始日期不可晚於結束日期",
    path: ["to"],
  });

// 以台灣時間的次日零點為上界，保留結束日最後一秒的所有微秒。
export function auditRange(from?: string, to?: string) {
  const start = (day: string) => Date.parse(`${day}T00:00:00+08:00`);
  return {
    since: from ? new Date(start(from)) : undefined,
    until: to ? new Date(start(to) + 86_400_000) : undefined,
  };
}
