import { resolveEntity } from "../../../admin/registry";
import { saveEntity } from "../../../admin/pipeline";
import { readSaveBody } from "../../../admin/saveAssets.ts";

export default defineEventHandler(async (event) => {
  const { entity, id } = resolveEntity(event);
  const body = await readSaveBody(event);
  return saveEntity(event, entity, id, body);
});
