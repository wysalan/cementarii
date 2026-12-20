// 各來源的 adapter：搜尋候選項目、擷取成和表單相同結構的部分資料（只用 fetch，Worker 與腳本都能用）
import { MATERIAL_CATEGORIES, type MaterialDraft } from "../admin/schemas";
import { fetchHoyowiki, HOYOWIKI_MENU, HOYOWIKI_PAGE_SIZE, hoyowikiListRequest } from "./hoyowiki";
import type { SourceId } from "./suggest";
import { fetchYatta, yattaMaterialOf } from "./yatta";

export type EntityKind = "characters" | "weapons" | "artifacts" | "materials";

export type SourceCandidate = { ref: string; name: string; icon?: string; note?: string };

/** 和表單相同結構的部分資料 */
export type SourceDraft = Record<string, unknown>;

export type SourceAdapter = {
  id: SourceId;
  search: Partial<Record<EntityKind, (query: string) => Promise<SourceCandidate[]>>>;
  fetch: Partial<Record<EntityKind, (ref: string) => Promise<SourceDraft>>>;
};

const SEARCH_LIMIT = 20;
const LIST_TTL = 10 * 60 * 1000;

/** 整份列表在記憶體裡快取一段時間，避免每次搜尋都重抓 */
function cachedList<T>(load: () => Promise<T>) {
  let cached: { at: number; value: Promise<T> } | undefined;
  return () => {
    if (!cached || Date.now() - cached.at > LIST_TTL) {
      const value = load();
      cached = { at: Date.now(), value };
      value.catch(() => (cached = undefined));
    }
    return cached.value;
  };
}

/** 名稱包含關鍵字，或 ID 完全相同 */
const matches = (query: string, id: string | number, name: string) =>
  String(id) === query.trim() || name.toLowerCase().includes(query.trim().toLowerCase());

// ---------- Yatta ----------

type YattaListItem = { id: number; name: string; icon: string; rank?: number };

const yattaLists = Object.fromEntries(
  (
    [
      ["characters", "avatar"],
      ["weapons", "weapon"],
      ["artifacts", "reliquary"],
      ["materials", "material"],
    ] as const
  ).map(([entity, endpoint]) => [
    entity,
    cachedList(async () => Object.values((await fetchYatta(endpoint)).items) as YattaListItem[]),
  ]),
) as Record<EntityKind, () => Promise<YattaListItem[]>>;

const yattaSearch = (entity: EntityKind) => async (query: string) =>
  (await yattaLists[entity]())
    .filter((x) => matches(query, x.id, x.name))
    .slice(0, SEARCH_LIMIT)
    .map((x) => ({
      ref: String(x.id),
      name: x.name,
      icon: x.icon,
      note: x.rank ? `${x.rank}★・${x.id}` : String(x.id),
    }));

export const yattaAdapter: SourceAdapter = {
  id: "yatta",
  search: {
    characters: yattaSearch("characters"),
    weapons: yattaSearch("weapons"),
    artifacts: yattaSearch("artifacts"),
    materials: yattaSearch("materials"),
  },
  fetch: {
    async materials(ref) {
      const id = Number(ref);
      const m = yattaMaterialOf(id, await fetchYatta(`material/${id}`));
      return {
        id,
        // 對應不到的類型不填，由表單選擇
        ...(m.category && m.category in MATERIAL_CATEGORIES
          ? { category: m.category as MaterialDraft["category"] }
          : {}),
        rarity: m.rarity,
        icon: m.icon,
        sourceRefs: { yatta: id },
        i18n: {
          "zh-TW": {
            name: m.name,
            typeText: m.typeText,
            description: m.description,
            sources: m.sources,
          },
        },
      } satisfies Partial<MaterialDraft>;
    },
  },
};

// ---------- HoYoWiki ----------

type HoyowikiListItem = { entry_page_id: string; name: string; icon_url: string };

const hoyowikiList = (menuId: string) =>
  cachedList(async () => {
    const all: HoyowikiListItem[] = [];
    for (let page = 1; ; page++) {
      const data = await fetchHoyowiki(hoyowikiListRequest(menuId, page));
      all.push(...data.list);
      if (page * HOYOWIKI_PAGE_SIZE >= Number(data.total) || !data.list.length) return all;
    }
  });
const hoyowikiCharacters = hoyowikiList(HOYOWIKI_MENU.characters);

export const hoyowikiAdapter: SourceAdapter = {
  id: "hoyowiki",
  search: {
    async characters(query) {
      return (await hoyowikiCharacters())
        .filter((x) => matches(query, x.entry_page_id, x.name))
        .slice(0, SEARCH_LIMIT)
        .map((x) => ({ ref: x.entry_page_id, name: x.name, icon: x.icon_url }));
    },
  },
  fetch: {},
};

export const SOURCE_ADAPTERS: SourceAdapter[] = [yattaAdapter, hoyowikiAdapter];

export const isEntityKind = (v: string): v is EntityKind =>
  ["characters", "weapons", "artifacts", "materials"].includes(v);
