import { deleteBody } from "#shared/admin/schemas";
import { resolveEntity } from "../../../admin/registry";
import { deleteEntity } from "../../../admin/pipeline";

export default defineEventHandler(async (event) => {
  const { entity, id } = resolveEntity(event);
  const { hash } = await readValidatedBody(event, deleteBody.parse);
  await deleteEntity(event, entity, id, hash);
  setResponseStatus(event, 204);
});
