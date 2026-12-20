import { resolveEntity } from "../../../admin/registry";
import { loadEntity } from "../../../admin/pipeline";

export default defineEventHandler(async (event) => {
  const { entity, id } = resolveEntity(event);
  return loadEntity(event, entity, id);
});
