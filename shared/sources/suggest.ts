// 擷取結果與目前資料的比對：逐欄列出各來源的值，依欄位的優先來源選出預設值
import { canonicalJson } from "./text";

export type SourceId = "yatta" | "hoyowiki" | "lunaris" | "ennead" | "paimon";

export type FieldSuggestion = {
  /** 欄位路徑，例如 i18n.zh-TW.name */
  path: string;
  current: unknown;
  /** 各來源的值（沒有提供這個欄位的來源不列） */
  values: Partial<Record<SourceId, unknown>>;
  /** 預設採用的來源 */
  pick: SourceId;
  /** fill：目前為空或仍是新增表單的預設值；differ：已有其他值且和來源不同 */
  status: "fill" | "differ";
};

const isPlainObject = (v: unknown): v is Record<string, unknown> =>
  typeof v === "object" && v !== null && !Array.isArray(v);

/** NULL、undefined、空字串、空陣列、空物件 */
export const isEmptyValue = (v: unknown) =>
  v == null ||
  v === "" ||
  (Array.isArray(v) && v.length === 0) ||
  (isPlainObject(v) && Object.keys(v).length === 0);

const same = (a: unknown, b: unknown) => canonicalJson(a) === canonicalJson(b);

/**
 * 逐欄比對：物件逐層展開，陣列與其他值視為一個欄位
 * - 只列出至少有一個來源的值和目前不同的欄位
 * - pick 依 priority(path) 的順序，取第一個有提供值的來源；priority 沒列到的來源排在最後
 * - 目前有值、來源是空的（例如來源還沒有翻譯）不列出，避免清掉既有內容
 */
export function suggestFields(
  current: unknown,
  sources: Partial<Record<SourceId, unknown>>,
  priority: (path: string) => SourceId[],
  path = "",
  defaults?: unknown,
): FieldSuggestion[] {
  const provided = Object.entries(sources).filter(([, v]) => v !== undefined) as [
    SourceId,
    unknown,
  ][];
  if (!provided.length) return [];

  // 目前的值與所有來源都是物件（或目前是空的）時逐層展開
  if ((isPlainObject(current) || current == null) && provided.every(([, v]) => isPlainObject(v))) {
    const keys = new Set(provided.flatMap(([, v]) => Object.keys(v as object)));
    return [...keys].flatMap((k) =>
      suggestFields(
        (current as Record<string, unknown> | null | undefined)?.[k],
        Object.fromEntries(provided.map(([s, v]) => [s, (v as Record<string, unknown>)[k]])),
        priority,
        path ? `${path}.${k}` : k,
        isPlainObject(defaults) ? defaults[k] : undefined,
      ),
    );
  }

  const values = Object.fromEntries(
    provided.filter(([, v]) => !(isEmptyValue(v) && !isEmptyValue(current))),
  ) as Partial<Record<SourceId, unknown>>;
  const ids = Object.keys(values) as SourceId[];
  if (!ids.length || ids.every((s) => same(values[s], current))) return [];
  const order = priority(path);
  const pick = order.find((s) => s in values) ?? ids.sort((a, b) => a.localeCompare(b))[0]!;
  // 預設值不算既有資料，仍保留 current 供使用者還原擷取前的表單。
  const fill = isEmptyValue(current) || (defaults !== undefined && same(current, defaults));
  return [{ path, current, values, pick, status: fill ? "fill" : "differ" }];
}

/** 依路徑設定值（中間的物件不存在時建立） */
export function setPath<T>(target: T, path: string, value: unknown): T {
  const keys = path.split(".");
  let node = target as Record<string, unknown>;
  for (const k of keys.slice(0, -1)) {
    if (!isPlainObject(node[k])) node[k] = {};
    node = node[k] as Record<string, unknown>;
  }
  node[keys.at(-1)!] = value;
  return target;
}

/**
 * 把選好的來源套用到目前的資料，回傳新的一份（不修改原本的）
 * @param picks 欄位路徑 → 採用的來源；undefined 表示維持目前的值
 */
export function applySuggestions<T>(
  current: T,
  suggestions: FieldSuggestion[],
  picks: Record<string, SourceId | undefined> = {},
): T {
  const next = structuredClone(current);
  for (const s of suggestions) {
    const source = s.path in picks ? picks[s.path] : s.pick;
    if (source !== undefined && source in s.values)
      setPath(next, s.path, structuredClone(s.values[source]));
  }
  return next;
}

/**
 * 陣列項目的對應（故事、語音、技能、衣裝）：先以標題＋第幾次出現對應（同標題的項目依序配對），
 * 剩下的再以內容對應；回傳產生的每一項對應到目前的第幾項，對應不到的是新項目
 */
export function matchItems<T>(
  current: T[],
  generated: T[],
  title: (item: T) => string,
  content: (item: T) => string,
) {
  const keysOf = (list: T[]) => {
    const seen = new Map<string, number>();
    return list.map((item) => {
      const n = (seen.get(title(item)) ?? 0) + 1;
      seen.set(title(item), n);
      return `${title(item)}#${n}`;
    });
  };
  const byKey = new Map(keysOf(current).map((k, i) => [k, i]));
  const used = new Set<number>();
  const match: (number | undefined)[] = keysOf(generated).map((k) => {
    const j = byKey.get(k);
    if (j !== undefined) used.add(j);
    return j;
  });
  generated.forEach((g, i) => {
    if (match[i] !== undefined) return;
    const j = current.findIndex((c, ci) => !used.has(ci) && content(c) === content(g));
    if (j >= 0) {
      match[i] = j;
      used.add(j);
    }
  });
  return match;
}

export type ItemChange<T> = {
  /** 產生的第幾項（從 0 開始） */
  index: number;
  /** new：目前沒有；changed：對應到目前的項目但內容不同 */
  status: "new" | "changed";
  item: T;
  current?: T;
};

/** 列出新項目與內容不同的項目 */
export function diffItems<T>(current: T[], generated: T[], match: (number | undefined)[]) {
  return generated.flatMap((item, index): ItemChange<T>[] => {
    const j = match[index];
    if (j === undefined) return [{ index, status: "new", item }];
    return same(current[j], item) ? [] : [{ index, status: "changed", item, current: current[j] }];
  });
}
