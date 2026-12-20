import { z } from "zod";
import { and, desc, eq, type SQL } from "drizzle-orm";

const query = z.object({
  entity: z.string().optional(),
  id: z.string().optional(),
  limit: z.coerce.number().int().min(1).max(200).default(50),
});

/** 修改紀錄，新的在前 */
export default defineEventHandler(async (event) => {
  const { entity, id, limit } = await getValidatedQuery(event, query.parse);
  const log = tables.adminAuditLog;
  const conditions: SQL[] = [];
  if (entity) conditions.push(eq(log.entity, entity));
  if (id) conditions.push(eq(log.entityId, id));
  return useAdminDb(event)
    .select()
    .from(log)
    .where(conditions.length ? and(...conditions) : undefined)
    .orderBy(desc(log.at), desc(log.id))
    .limit(limit);
});
