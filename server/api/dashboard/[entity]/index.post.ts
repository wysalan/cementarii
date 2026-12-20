import { saveBody } from "#shared/admin/schemas";
import { resolveEntity } from "../../../admin/registry";
import { saveEntity } from "../../../admin/pipeline";

export default defineEventHandler(async (event) => {
  const { entity } = resolveEntity(event);
  const body = await readValidatedBody(event, saveBody.parse);
  setResponseStatus(event, 201);
  return saveEntity(event, entity, undefined, body);
});
