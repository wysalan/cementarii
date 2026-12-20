import { listQuery } from "#shared/admin/schemas";
import { resolveEntity } from "../../../admin/registry";

export default defineEventHandler(async (event) => {
  const { entity } = resolveEntity(event);
  const query = await getValidatedQuery(event, listQuery.parse);
  return entity.list(useAdminDb(event), query);
});
