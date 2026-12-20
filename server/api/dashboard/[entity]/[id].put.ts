import { saveBody } from "#shared/admin/schemas";
import { resolveEntity } from "../../../admin/registry";
import { saveEntity } from "../../../admin/pipeline";

export default defineEventHandler(async (event) => {
  const { entity, id } = resolveEntity(event);
  const body = await readValidatedBody(event, saveBody.parse);
  return saveEntity(event, entity, id, body);
});
