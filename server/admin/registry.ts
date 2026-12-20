import type { H3Event } from "h3";
import type { AnyAdminEntity } from "./entity";
import { artifacts } from "./entities/artifacts";
import { characters } from "./entities/characters";
import { materials } from "./entities/materials";
import { versions } from "./entities/versions";
import { weapons } from "./entities/weapons";

const entities: Record<string, AnyAdminEntity> = {
  characters,
  weapons,
  artifacts,
  materials,
  versions,
};

/** 依名稱取得 entity */
export const entityByName = (name: string): AnyAdminEntity | undefined => entities[name];

/** 依路由參數取得 entity 與主鍵；不存在就回 404 */
export function resolveEntity(event: H3Event) {
  const entity = entities[getRouterParam(event, "entity") ?? ""];
  if (!entity) throw createError({ statusCode: 404, message: "沒有這種資料" });
  const raw = getRouterParam(event, "id");
  if (raw === undefined) return { entity, id: undefined };
  const id = entity.parseId(decodeURIComponent(raw));
  if (id === undefined) throw createError({ statusCode: 404, message: "找不到資料" });
  return { entity, id };
}
