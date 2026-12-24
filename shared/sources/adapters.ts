// 各來源的 adapter：搜尋候選項目、擷取成和表單相同結構的部分資料（只用 fetch，Worker 與腳本都能用）
import { MATERIAL_CATEGORIES, type MaterialDraft } from "../admin/schemas";
import { TRAVELER_IDS, travelerOf, type VersionDate, yattaCharacterOf } from "./character";
import { characterDraftOf, type FetchedCharacter } from "./characterFetch";
import { yattaArtifactOf, yattaArtifactStories } from "./artifact";
import {
  fetchHoyowiki,
  HOYOWIKI_MENU,
  HOYOWIKI_PAGE_SIZE,
  hoyowikiEntryRequest,
  hoyowikiListRequest,
  hoyowikiTalentQuotes,
} from "./hoyowiki";
import type { SourceId } from "./suggest";
import { slugify } from "./text";
import { yattaStory, yattaWeaponOf } from "./weapon";
import { fetchYatta, yattaMaterialOf } from "./yatta";

export type EntityKind = "characters" | "weapons" | "artifacts" | "materials";

export type SourceCandidate = { ref: string; name: string; icon?: string; note?: string };

/** 和表單相同結構的部分資料；$notes 是給後台看的說明（例如哪些欄位無法自動整理），不會填入表單 */
export type SourceDraft = Record<string, unknown> & { $notes?: string[] };

/** 擷取時的其他資訊 */
export type FetchContext = {
  /** 角色的 slug（旅行者依 slug 決定元素與性別） */
  slug?: string;
  /** 這次擷取的各來源 ID */
  refs: Partial<Record<SourceId, string>>;
  /** 推算實裝版本用的各版本更新日 */
  versions: () => Promise<VersionDate[]>;
  /** 同一次擷取內共用的請求（例如兩個來源都要用的 HoYoWiki 條目） */
  once: <T>(key: string, load: () => Promise<T>) => Promise<T>;
};

export type SourceAdapter = {
  id: SourceId;
  search: Partial<Record<EntityKind, (query: string) => Promise<SourceCandidate[]>>>;
  fetch: Partial<Record<EntityKind, (ref: string, ctx: FetchContext) => Promise<SourceDraft>>>;
};

/** 每次擷取一個新的 context */
export function fetchContext(
  refs: FetchContext["refs"],
  slug: string | undefined,
  versions: FetchContext["versions"],
): FetchContext {
  const cache = new Map<string, Promise<unknown>>();
  return {
    slug,
    refs,
    versions,
    once: (key, load) => {
      if (!cache.has(key)) cache.set(key, load());
      return cache.get(key) as ReturnType<typeof load>;
    },
  };
}

const SEARCH_LIMIT = 20;
const LIST_TTL = 10 * 60 * 1000;

/**
 * 整份列表在記憶體裡快取一段時間，避免每次搜尋都重抓。
 * 只存抓到的結果，不存 Promise：Workers 的請求中斷時，它發出的 fetch 不會再有結果，等它的請求會一起卡住
 */
export function cachedList<T>(load: () => Promise<T>) {
  let cached: { at: number; value: T } | undefined;
  return async () => {
    if (!cached || Date.now() - cached.at > LIST_TTL)
      cached = { at: Date.now(), value: await load() };
    return cached.value;
  };
}

/** 英文名稱轉成 slug，例如 Yumemizuki Mizuki → yumemizuki-mizuki（與既有 124 位角色相符） */
export const slugOf = (name: string) =>
  name
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");

/** 名稱包含關鍵字，或 ID 完全相同 */
const matches = (query: string, id: string | number, name: string) =>
  String(id) === query.trim() || name.toLowerCase().includes(query.trim().toLowerCase());

// ---------- Yatta ----------

type YattaListItem = {
  id: number;
  name: string;
  icon: string;
  rank?: number;
  type?: string; // 武器類型代碼
  isWeaponSkin?: boolean;
  route?: string;
};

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

export async function yattaListItem(entity: EntityKind, ref: string) {
  return (await yattaLists[entity]()).find((x) => String(x.id) === ref);
}

const yattaSearch = (entity: EntityKind) => async (query: string) =>
  (await yattaLists[entity]())
    // 武器外觀（例如「星鋒劍·源光」）不是獨立的武器
    .filter((x) => !x.isWeaponSkin)
    .filter((x) => matches(query, x.id, x.name))
    .slice(0, SEARCH_LIMIT)
    .map((x) => ({
      ref: String(x.id),
      name: x.name,
      icon: x.icon,
      note: x.rank ? `${x.rank}★・${x.id}` : String(x.id),
    }));

/** 新增角色時盡量預填 slug，英文資料不完整仍可先匯入繁中資料。 */
export async function suggestedCharacterSlug(ref: string) {
  const [id, element] = ref.split("-");
  const variant = Object.entries(TRAVELER_IDS).find(([, gameId]) => gameId === Number(id))?.[0];
  if (variant && element) return `${variant}-${element}`;
  const en = await fetchYatta(`avatar/${Number(id)}`, "en").catch(() => undefined);
  return typeof en?.name === "string" ? slugOf(en.name) : "";
}

export const yattaAdapter: SourceAdapter = {
  id: "yatta",
  search: {
    characters: yattaSearch("characters"),
    weapons: yattaSearch("weapons"),
    artifacts: yattaSearch("artifacts"),
    materials: yattaSearch("materials"),
  },
  fetch: {
    async characters(ref, ctx) {
      const gameId = Number(ref.split("-")[0]);
      const slug = ctx.slug || (await suggestedCharacterSlug(ref));
      const traveler = travelerOf(slug);
      const [avatar, fetter, versions] = await Promise.all([
        fetchYatta(`avatar/${traveler ? `${gameId}-${traveler.element}` : gameId}`),
        fetchYatta(`avatarFetter/${gameId}`),
        ctx.versions(),
      ]);
      const notes: string[] = [];
      const wikiId = ctx.refs.hoyowiki;
      const c = await yattaCharacterOf({
        slug,
        gameId,
        avatar,
        fetter,
        versions,
        quotes: wikiId ? () => optionalTalentQuotes(ctx, wikiId, notes) : undefined,
      });
      return { $notes: notes, ...characterDraftOf(c), ...(ctx.slug ? {} : { slug }) };
    },
    async weapons(ref, ctx) {
      const id = Number(ref);
      const [y, list] = await Promise.all([fetchYatta(`weapon/${id}`), yattaLists.weapons()]);
      const storyId = (y.storyId as string[] | undefined)?.[0];
      const story = storyId
        ? yattaStory(await fetchYatta(`readable/Weapon${storyId}`).catch(() => null))
        : null;
      const { notes, ...w } = yattaWeaponOf({
        y,
        typeCode: list.find((x) => Number(x.id) === id)?.type ?? "",
        story,
      });
      return {
        ...w,
        ...(ctx.slug ? {} : { slug: await englishSlug(`weapon/${id}`) }),
        $notes: notes,
      };
    },
    async artifacts(ref, ctx) {
      const id = Number(ref);
      const y = await fetchYatta(`reliquary/${id}`);
      const a = yattaArtifactOf({
        y,
        stories: await yattaArtifactStories(y, (e) => fetchYatta(e)),
      });
      return {
        ...a,
        pieces: Object.fromEntries(a.pieces.map(({ slot, ...p }) => [slot, p])),
        ...(ctx.slug ? {} : { slug: await englishSlug(`reliquary/${id}`) }),
      };
    },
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
        sourceRefs: {},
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

/** 新增時由 Yatta 的英文名稱產生 slug（與既有的武器、聖遺物全部相符） */
async function englishSlug(endpoint: string) {
  const en = await fetchYatta(endpoint, "en").catch(() => undefined);
  if (!en?.name) return "";
  return slugify(en.name);
}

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

function hoyowikiEntryOf(ctx: FetchContext, id: string) {
  return ctx.once(`hoyowiki:${id}`, () => fetchHoyowiki(hoyowikiEntryRequest(id)));
}

/** 引言只用來補充技能說明；條目下載或解析失敗時仍回傳 Yatta 的資料。 */
export async function optionalTalentQuotes(ctx: FetchContext, id: string, notes: string[]) {
  try {
    return hoyowikiTalentQuotes(await hoyowikiEntryOf(ctx, id));
  } catch (e) {
    notes.push(`無法取得 HoYoWiki 技能引言：${e instanceof Error ? e.message : String(e)}`);
    return new Map<string, string>();
  }
}

/** HoYoWiki 角色條目的基本資料（名稱、稱號、所屬、命之座、聲優、生日、簡介），只作為比對用的第二來源 */
export function hoyowikiCharacterOf(entry: any): FetchedCharacter {
  const info = new Map<string, string>();
  for (const m of entry.page.modules)
    for (const c of m.components)
      if (c.component_id === "baseInfo")
        for (const x of JSON.parse(c.data).list as { key: string; value: string[] }[])
          info.set(x.key, x.value.map((v) => v.replace(/<[^>]*>/g, "").trim()).join("、"));
  const text = (key: string) => info.get(key) || undefined;
  const birthday = /^(\d+)月(\d+)日$/.exec(info.get("生日") ?? "");
  const voiceActors = {
    zhCN: text("華語 CV"),
    en: text("英語 CV"),
    ja: text("日語 CV"),
    ko: text("韓語 CV"),
  };
  return {
    ...(birthday ? { birthMonth: Number(birthday[1]), birthDay: Number(birthday[2]) } : {}),
    i18n: {
      "zh-TW": {
        name: text("名字") ?? entry.page.name,
        title: text("稱號"),
        affiliation: text("所屬"),
        constellationName: text("命之座"),
        description: entry.page.desc?.replace(/<[^>]*>/g, "").trim() || undefined,
        voiceActors: Object.values(voiceActors).some(Boolean) ? voiceActors : undefined,
      } as CharacterI18n,
    },
  };
}
type CharacterI18n = NonNullable<FetchedCharacter["i18n"]>["zh-TW"];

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
  fetch: {
    async characters(ref, ctx) {
      return hoyowikiCharacterOf(await hoyowikiEntryOf(ctx, ref));
    },
  },
};

export const SOURCE_ADAPTERS: SourceAdapter[] = [yattaAdapter, hoyowikiAdapter];

export const isEntityKind = (v: string): v is EntityKind =>
  ["characters", "weapons", "artifacts", "materials"].includes(v);
