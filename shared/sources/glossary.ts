import type { Glossary } from "../../server/db/schema/types";

export const LINK_ALIAS_KEYS = [
  "linkToEffect",
  "linkToTalent",
  "linkToPassive",
  "linkToConstellation",
] as const;
export type LinkAliasKey = (typeof LINK_ALIAS_KEYS)[number];
const LINK_ALIAS_KEY_OF: Record<string, LinkAliasKey> = {
  normal_attack: "linkToTalent",
  elemental_skill: "linkToTalent",
  elemental_burst: "linkToTalent",
  alternate_sprint: "linkToTalent",
  passive: "linkToPassive",
  constellation: "linkToConstellation",
};
export const LINK_TYPE = {
  normal_attack: "talent",
  elemental_skill: "talent",
  elemental_burst: "talent",
  alternate_sprint: "talent",
  passive: "passive",
  constellation: "constellation",
};

/**
 * 找出 `{LINK}` 關鍵字對應的類型與名稱
 * 順序：名詞說明中的別名（`linkTo*`）→ 技能名稱 → 相關效果（`relatedEffects`）
 */
export function resolveLink(
  keyword: string,
  linkTypeOf: Map<string, string>,
  glossary: Glossary | null,
): [type: string, name: string] {
  const aliases = [
    ["effect", glossary?.linkToEffect],
    ["talent", glossary?.linkToTalent],
    ["passive", glossary?.linkToPassive],
    ["constellation", glossary?.linkToConstellation],
  ] as const;
  for (const [type, map] of aliases) {
    const target = map && Object.hasOwn(map, keyword) ? map[keyword]?.trim() : undefined;
    if (target) return [type, target];
  }
  const type = linkTypeOf.get(keyword);
  if (type) return [type, keyword];
  if (glossary?.relatedEffects?.[keyword] !== undefined) return ["effect", keyword];
  return ["unknown", keyword];
}

export function linkKeywords(texts: string[]) {
  return new Set(
    texts.flatMap((text) =>
      [...text.matchAll(/\{LINK\}([\s\S]*?)\{\/LINK\}/g)]
        .map((m) => stripKeyword(m[1]!.replace(/<[^>]*>/g, "")))
        .filter(Boolean),
    ),
  );
}

/** 從技能描述追蹤實際使用的別名與效果，沒有入口的循環引用仍算未使用。 */
export function unusedGlossaryEntries(
  glossary: Glossary,
  abilities: { kind: keyof typeof LINK_TYPE; name: string; description: string }[],
) {
  const types = new Map(abilities.map((a) => [a.name, LINK_TYPE[a.kind]]));
  const unused = new Map<LinkAliasKey | "relatedEffects", Set<string>>();
  for (const key of [...LINK_ALIAS_KEYS, "relatedEffects"] as const)
    unused.set(key, new Set(Object.keys(glossary[key] ?? {})));
  const keywords = linkKeywords(abilities.map((a) => a.description));
  for (const word of keywords) {
    const alias = LINK_ALIAS_KEYS.find((k) => glossary[k]?.[word]);
    if (alias) unused.get(alias)!.delete(word);
    const [type, name] = resolveLink(word, types, glossary);
    if (type === "effect" && unused.get("relatedEffects")!.delete(name)) {
      for (const next of linkKeywords([glossary.relatedEffects![name]!])) keywords.add(next);
    }
  }
  return unused;
}

/** 去掉關鍵字中的引號與書名號 */
export const stripKeyword = (s: string) => s.replace(/[「」『』《》〈〉]/g, "").trim();

/**
 * 找出 {LINK} 關鍵字中，前端（resolveLink）對不到的，補上 glossary 的 linkTo* 別名：
 * 依序在 relatedEffects 的名稱（包含關鍵字者，例如 強化效果 → 額外強化效果）、relatedEffects 的說明、
 * 天賦、固有天賦、命之座的描述中尋找提到關鍵字的項目，只有一個符合時才加入；
 * 多個符合時，若只有一個的名稱包含關鍵字（夜魂加持 → 夜魂加持·伊法）就選它，其餘只列出不處理。
 * 既有的別名不會被修改
 */
export function inferLinkAliases(
  glossary: Glossary,
  abilities: { kind: string; i18n: { name: string; description: string } }[],
) {
  // 搜尋用的純文字：去掉 {LINK}…{/LINK}（避免對到連結本身）與標籤
  const plain = (s: string) => s.replace(/\{LINK\}.*?\{\/LINK\}/g, "").replace(/<[^>]*>/g, "");
  const effects = glossary.relatedEffects ?? {};
  const names = new Set(abilities.map((a) => a.i18n.name));
  const keywords = linkKeywords([
    ...abilities.map((a) => a.i18n.description),
    ...Object.values(effects),
  ]);
  const added: { key: LinkAliasKey; keyword: string; target: string }[] = [];
  const skipped: string[] = [];
  for (const kw of keywords) {
    if (!kw || names.has(kw) || kw in effects || LINK_ALIAS_KEYS.some((k) => glossary[k]?.[kw]))
      continue;
    const keyHits = Object.keys(effects).filter((name) => name.includes(kw));
    let hits = keyHits.length
      ? keyHits
      : Object.entries(effects)
          .filter(([, text]) => plain(text).includes(kw))
          .map(([name]) => name);
    let key: LinkAliasKey | undefined = hits.length ? "linkToEffect" : undefined;
    for (const k of ["linkToTalent", "linkToPassive", "linkToConstellation"] as const) {
      if (key) break;
      hits = [
        ...new Set(
          abilities
            .filter(
              (a) => LINK_ALIAS_KEY_OF[a.kind] === k && plain(a.i18n.description).includes(kw),
            )
            .map((a) => a.i18n.name),
        ),
      ];
      if (hits.length) key = k;
    }
    const named = hits.filter((name) => name.includes(kw));
    if (hits.length > 1 && named.length === 1) hits = named;
    if (key && hits.length === 1) added.push({ key, keyword: kw, target: hits[0]! });
    else skipped.push(key ? `「${kw}」有多個符合：${hits.join("、")}` : `「${kw}」找不到對應`);
  }
  const merged = structuredClone(glossary);
  for (const a of added) (merged[a.key] ??= {})[a.keyword] = a.target;
  return { glossary: merged, added, skipped };
}
