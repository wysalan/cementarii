// 角色擷取：產生的資料轉成表單結構、與目前的資料比對、依挑選的結果套用
import { abilityKey, abilityOrder, costOrder } from "../admin/order";
import type { CharacterDraft } from "../admin/schemas";
import type { yattaCharacterOf } from "./character";
import { diffStories, diffVoicelines, type LoreDiff, mergeStories, mergeVoicelines } from "./lore";
import {
  applySuggestions,
  type FieldSuggestion,
  isEmptyValue,
  matchItems,
  type SourceId,
  suggestFields,
} from "./suggest";
import { canonicalJson } from "./text";

type Ability = CharacterDraft["abilities"][number];
type Outfit = CharacterDraft["outfits"][number];
type Lore = CharacterDraft["lore"]["zh-TW"];
type Story = Lore["stories"][number];
type Voiceline = Lore["voicelines"][number];

/** 來源擷取到的角色（只有部分欄位） */
export type FetchedCharacter = Partial<Omit<CharacterDraft, "status" | "sourceRefs" | "slug">>;

/** yattaCharacterOf 的結果轉成表單的結構 */
export function characterDraftOf(
  c: Awaited<ReturnType<typeof yattaCharacterOf>>,
): FetchedCharacter {
  const { locale: _, ...text } = c.i18n as typeof c.i18n & { locale?: string };
  const { locale: __, ...lore } = c.lore as typeof c.lore & { locale?: string };
  const { slug: ___, releasedAt, ...row } = c.row;
  return {
    ...(row as Omit<FetchedCharacter, "releasedAt">),
    releasedAt: releasedAt.toISOString(),
    i18n: { "zh-TW": text as CharacterDraft["i18n"]["zh-TW"] },
    lore: { "zh-TW": lore as Lore },
    abilities: c.abilities
      .map(({ i18n: { locale: _l, ...t }, ...a }) => ({ ...a, i18n: { "zh-TW": t } }) as Ability)
      .sort(abilityOrder),
    costs: [...c.costs].sort(costOrder),
    outfits: c.outfits.map(({ name, description, ...o }) => ({
      ...o,
      i18n: { "zh-TW": { name, description } },
    })),
  };
}

/**
 * 以產生的項目為主，但產生的值是空的、目前有值時保留目前的值（物件逐層處理）。
 * 例如衣裝的實裝版本來源沒有，手動填的不會被清掉
 */
export function fillFrom<T>(current: T, generated: T): T {
  if (isPlainObject(current) && isPlainObject(generated)) {
    const out: Record<string, unknown> = { ...generated };
    for (const k of Object.keys(current))
      out[k] = k in generated ? fillFrom(current[k], generated[k]) : current[k];
    return out as T;
  }
  return isEmptyValue(generated) && !isEmptyValue(current) ? current : generated;
}

const isPlainObject = (v: unknown): v is Record<string, unknown> =>
  typeof v === "object" && v !== null && !Array.isArray(v);

export type ItemChange<T> = {
  key: string;
  /** new：目前沒有；changed：目前有但內容不同 */
  status: "new" | "changed";
  /** 套用後的內容（已保留目前有值、來源是空的欄位） */
  item: T;
  current?: T;
};

/** 以 key 對應的項目（技能、衣裝）：列出新增與內容不同的；目前才有的項目不列（套用時保留） */
function diffByKey<T>(
  current: T[],
  generated: T[],
  keyOf: (x: T) => string,
  merge: (c: T, g: T) => T = fillFrom,
): ItemChange<T>[] {
  const byKey = new Map(current.map((c) => [keyOf(c), c]));
  return generated.flatMap((g): ItemChange<T>[] => {
    const key = keyOf(g);
    const c = byKey.get(key);
    if (!c) return [{ key, status: "new", item: g }];
    const item = merge(c, g);
    return canonicalJson(item) === canonicalJson(c)
      ? []
      : [{ key, status: "changed", item, current: c }];
  });
}

/** Yatta 缺引言且 HoYoWiki 沒有補上時，保留既有技能末尾的引言。 */
function mergeAbility(current: Ability, generated: Ability) {
  const item = fillFrom(current, generated);
  if (item.kind === "elemental_skill" || item.kind === "elemental_burst") {
    const text = item.i18n["zh-TW"];
    const old = current.i18n["zh-TW"];
    const quote = old.description?.match(/\n\n<em>[^<]*<\/em>\s*$/)?.[0];
    if (quote && old.name === text.name && text.description && !text.description.includes("<em>"))
      text.description += quote;
  }
  return item;
}

/**
 * 把來源的固有天賦、命之座換成目前表單上的順序，之後才能以 abilityKey 對應。
 * 後台可以拖曳排序，也可以手動新增項目，順序不一定和來源相同：先以名稱對應，再以圖示對應（改名）；
 * 對應不到的是新項目，原本的順序已經有別的項目時往後排
 */
export function alignAbilities(current: Ability[], generated: Ability[]): Ability[] {
  const movable = (a: Ability) => a.kind === "passive" || a.kind === "constellation";
  const from = current.filter(movable);
  const to = generated.filter(movable);
  const variant = (a: Ability) => `${a.kind}:${a.isEnhanced}`;
  const match = matchItems(
    from,
    to,
    (a) => `${variant(a)}:${a.i18n["zh-TW"].name}`,
    (a) => `${variant(a)}:${a.icon ?? a.i18n["zh-TW"].description}`,
  );
  // 命之座固定 6 個：名稱與圖示都換掉時（原本是佔位資料），同一個位置就是同一個命之座
  to.forEach((a, i) => {
    if (match[i] !== undefined || a.kind !== "constellation") return;
    const j = from.findIndex((c, k) => !match.includes(k) && abilityKey(c) === abilityKey(a));
    if (j >= 0) match[i] = j;
  });

  // 原版與加強版在同一個順序；只有一個對應得到時，另一個跟著它
  const slot = (a: Ability, sortOrder = a.sortOrder) => `${a.kind}:${sortOrder}`;
  const used = new Set(from.map((a) => slot(a)));
  const moved = new Map<string, number>();
  to.forEach((a, i) => {
    const j = match[i];
    if (j !== undefined && !moved.has(slot(a))) moved.set(slot(a), from[j]!.sortOrder);
  });
  const orders = new Map(
    to.map((a, i) => {
      const j = match[i];
      if (j !== undefined) return [a, from[j]!.sortOrder];
      let order = moved.get(slot(a));
      if (order === undefined) {
        order = a.sortOrder;
        while (used.has(slot(a, order))) order++;
        used.add(slot(a, order));
        moved.set(slot(a), order);
      }
      return [a, order];
    }),
  );
  return generated.map((a) => ({ ...a, sortOrder: orders.get(a) ?? a.sortOrder }));
}

export type CharacterFetchPlan = {
  /** 一般欄位（含素材消耗、數值等整個陣列比較的欄位） */
  fields: FieldSuggestion[];
  abilities: ItemChange<Ability>[];
  outfits: ItemChange<Outfit>[];
  stories: LoreDiff<Story>;
  voicelines: LoreDiff<Voiceline>;
};

/** 逐項比對的欄位，不列在一般欄位中 */
const ITEM_KEYS = ["abilities", "outfits", "lore"] as const;
/** 不由來源決定的欄位 */
const IGNORED_KEYS = ["slug", "status", "sourceRefs"] as const;

const withoutItems = (d: object) => {
  const out: Record<string, unknown> = { ...d };
  for (const k of [...ITEM_KEYS, ...IGNORED_KEYS]) delete out[k];
  return out;
};

/** 所有欄位都是 Yatta 優先，HoYoWiki 只是另一個可以改選的值 */
const PRIORITY: SourceId[] = ["yatta", "hoyowiki"];

/** 擷取結果與目前資料的比對；技能、衣裝、故事、語音只用 Yatta 的 */
export function planCharacterFetch(
  current: CharacterDraft,
  sources: Partial<Record<SourceId, FetchedCharacter>>,
  defaults?: CharacterDraft,
): CharacterFetchPlan {
  const fields = suggestFields(
    withoutItems(current),
    Object.fromEntries(Object.entries(sources).map(([id, d]) => [id, withoutItems(d)])),
    () => PRIORITY,
    "",
    defaults,
  );
  const y = sources.yatta;
  const lore = current.lore["zh-TW"];
  const yLore = y?.lore?.["zh-TW"];
  return {
    fields,
    abilities: y?.abilities
      ? diffByKey(
          current.abilities,
          alignAbilities(current.abilities, y.abilities),
          abilityKey,
          mergeAbility,
        )
      : [],
    outfits: y?.outfits ? diffByKey(current.outfits, y.outfits, (o) => String(o.outfitId)) : [],
    stories: diffStories(lore.stories, yLore?.stories ?? []),
    voicelines: diffVoicelines(lore.voicelines, yLore?.voicelines ?? []),
  };
}

export type CharacterFetchChoice = {
  /** 欄位路徑 → 採用的來源；undefined 表示維持目前的值 */
  fields: Record<string, SourceId | undefined>;
  abilities: Set<string>;
  outfits: Set<string>;
  /** LoreDiff.items 的 id */
  stories: Set<string>;
  voicelines: Set<string>;
};

/** 預設：欄位採用優先來源，項目全部套用 */
export const defaultChoice = (plan: CharacterFetchPlan): CharacterFetchChoice => ({
  fields: Object.fromEntries(plan.fields.map((f) => [f.path, f.pick])),
  abilities: new Set(plan.abilities.map((a) => a.key)),
  outfits: new Set(plan.outfits.map((o) => o.key)),
  stories: new Set(plan.stories.items.map((i) => i.id)),
  voicelines: new Set(plan.voicelines.items.map((i) => i.id)),
});

/** 依挑選的結果套用到目前的資料，回傳新的一份 */
export function applyCharacterFetch(
  current: CharacterDraft,
  plan: CharacterFetchPlan,
  choice: CharacterFetchChoice,
): CharacterDraft {
  const next = applySuggestions(current, plan.fields, choice.fields);

  const mergeByKey = <T>(
    list: T[],
    changes: ItemChange<T>[],
    picked: Set<string>,
    keyOf: (x: T) => string,
  ) => {
    const out = new Map(list.map((x) => [keyOf(x), x]));
    for (const c of changes) if (picked.has(c.key)) out.set(c.key, structuredClone(c.item));
    return [...out.values()];
  };
  next.abilities = mergeByKey(next.abilities, plan.abilities, choice.abilities, abilityKey).sort(
    abilityOrder,
  );
  next.outfits = mergeByKey(next.outfits, plan.outfits, choice.outfits, (o) =>
    String(o.outfitId),
  ).sort((a, b) => a.outfitId - b.outfitId);
  // 套用了來源的預設衣裝時，其他衣裝不再是預設
  const newDefault = plan.outfits.find((o) => choice.outfits.has(o.key) && o.item.isDefault);
  if (newDefault) for (const o of next.outfits) o.isDefault = String(o.outfitId) === newDefault.key;

  next.lore["zh-TW"] = {
    stories: mergeStories(plan.stories, choice.stories),
    voicelines: mergeVoicelines(plan.voicelines, choice.voicelines),
  };
  return next;
}
