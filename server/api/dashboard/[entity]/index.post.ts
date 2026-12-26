import { resolveEntity } from "../../../admin/registry";
import { saveEntity } from "../../../admin/pipeline";
import { readSaveBody } from "../../../admin/saveAssets.ts";

export default defineEventHandler(async (event) => {
  const { entity } = resolveEntity(event);
  const body = await readSaveBody(event);
  setResponseStatus(event, 201);
  return saveEntity(event, entity, undefined, body);
});
