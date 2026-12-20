import { deleteBody } from "#shared/admin/schemas";
import { resolveEntity } from "../../../../admin/registry";
import { setEntityStatus } from "../../../../admin/pipeline";

export default defineEventHandler(async (event) => {
  const { entity, id } = resolveEntity(event);
  const { hash } = await readValidatedBody(event, deleteBody.parse);
  return setEntityStatus(event, entity, id, "published", hash);
});
