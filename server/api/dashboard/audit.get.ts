import { and, desc, eq, gte, ilike, lt, type SQL } from "drizzle-orm";
import { auditQuery, auditRange } from "#shared/admin/audit";

/** 全站列表只讀摘要，單筆歷史及展開明細才需要前後快照。 */
export default defineEventHandler(async (event) => {
  const { entity, id, logId, action, actor, from, to, summary, limit, offset } =
    await getValidatedQuery(event, auditQuery.parse);
  const { since, until } = auditRange(from, to);
  const log = tables.adminAuditLog;
  const conditions: SQL[] = [];
  if (action) conditions.push(eq(log.action, action));
  if (actor) conditions.push(ilike(log.actor, `%${actor}%`));
  if (entity) conditions.push(eq(log.entity, entity));
  if (id) conditions.push(eq(log.entityId, id));
  if (logId) conditions.push(eq(log.id, logId));
  if (since) conditions.push(gte(log.at, since));
  if (until) conditions.push(lt(log.at, until));
  const db = useAdminDb(event);
  const query =
    summary === "1"
      ? db.select({
          id: log.id,
          at: log.at,
          actor: log.actor,
          entity: log.entity,
          entityId: log.entityId,
          action: log.action,
        })
      : db.select();
  return query
    .from(log)
    .where(and(...conditions))
    .orderBy(desc(log.at), desc(log.id))
    .limit(limit)
    .offset(offset);
});
