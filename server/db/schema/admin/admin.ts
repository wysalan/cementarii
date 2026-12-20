import { pgTable, pgEnum, integer, text, jsonb, timestamp, index } from "drizzle-orm/pg-core";

/** 後台的寫入動作 */
export const auditAction = pgEnum("audit_action", [
  "create",
  "update",
  "delete",
  "publish",
  "unpublish",
  "restore",
]);

/** 後台修改紀錄：每次寫入都存整份資料（主表加所有子表）的修改前後快照，用來查歷史與還原 */
export const adminAuditLog = pgTable(
  "admin_audit_log",
  {
    id: integer().primaryKey().generatedAlwaysAsIdentity(),
    at: timestamp({ withTimezone: true }).notNull().defaultNow(),
    actor: text().notNull(), // 登入者 email；排程寫入時為 task:<名稱>
    entity: text().notNull(), // characters、weapons…
    entityId: text().notNull(),
    action: auditAction().notNull(),
    before: jsonb(), // 新增時為 NULL
    after: jsonb(), // 刪除時為 NULL
  },
  (t) => [index("admin_audit_log_entity_idx").on(t.entity, t.entityId, t.at.desc())],
);

/** 排程的執行狀態 */
export const jobStatus = pgEnum("job_status", ["running", "success", "failed"]);

/** 排程的執行紀錄 */
export const jobRuns = pgTable(
  "job_runs",
  {
    id: integer().primaryKey().generatedAlwaysAsIdentity(),
    task: text().notNull(), // 例如 redeem-codes:sync
    startedAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
    finishedAt: timestamp({ withTimezone: true }),
    status: jobStatus().notNull().default("running"),
    summary: jsonb(),
    error: text(),
  },
  (t) => [index("job_runs_task_idx").on(t.task, t.startedAt.desc())],
);
