import type { Glossary } from "../../server/db/schema/types";
import { LINK_TYPE, linkKeywords, resolveLink } from "../sources/glossary";

type Ability = {
  kind: keyof typeof LINK_TYPE;
  name: string;
  description: string;
  isEnhanced: boolean;
};

/** 和前台共用名詞解析規則。別名指到已刪除的技能或效果時也要提醒。 */
export function missingCharacterData(abilities: Ability[], glossary: Glossary | null) {
  const quotes: string[] = [];
  for (const a of abilities) {
    if (a.kind !== "elemental_skill" && a.kind !== "elemental_burst") continue;
    const last = a.description.lastIndexOf("<em>");
    const quote =
      last < 0 ? undefined : a.description.slice(last).match(/^<em>(.*)<\/em>\s*$/s)?.[1];
    if (!quote?.replace(/<[^>]*>/g, "").trim()) {
      const kind = a.kind === "elemental_skill" ? "元素戰技" : "元素爆發";
      quotes.push(`${kind}${a.isEnhanced ? "（強化）" : ""}${a.name ? " · " + a.name : ""}`);
    }
  }
  const types = new Map(abilities.map((a) => [a.name, LINK_TYPE[a.kind]]));
  const effects = glossary?.relatedEffects ?? {};
  const keywords = linkKeywords([
    ...abilities.map((a) => a.description),
    ...Object.values(effects),
  ]);
  const links = [...keywords].filter((keyword) => {
    const [type, name] = resolveLink(keyword, types, glossary);
    if (type === "effect") return !Object.hasOwn(effects, name);
    return type === "unknown" || types.get(name) !== type;
  });
  return { quotes, links };
}
