import {
  type ImageAsset,
  itemAsset,
  portraitAssetsOf,
  relicAsset,
  skillAsset,
  weaponAssets,
} from "../sources/assets";
import { ARTIFACT_SLOTS } from "../sources/artifact";
import type { ArtifactDraft, CharacterDraft, WeaponDraft } from "./schemas";

/**
 * 發布前檢查：錯誤擋下發布（已發布的項目也擋下儲存），警告確認後仍可發布。
 * 規則只看資料本身；R2 有沒有圖片、版本日期這些外部事實由伺服器查好後傳入
 */
export type CheckIssue = {
  level: "error" | "warning";
  /** 表單欄位路徑，用來跳到對應的分頁 */
  path: string;
  message: string;
};

export type CheckFacts = {
  /** R2 還沒有的圖片（target） */
  missingAssets: ReadonlySet<string>;
  /** 素材 ID → 圖示檔名（素材消耗的圖片用） */
  materialIcons: ReadonlyMap<number, string>;
  /** 實裝版本的日期；版本沒有填日期是 null */
  releasedOn: string | null;
  /** 今天（UTC+8，YYYY-MM-DD） */
  today: string;
};

/** 檢查用到的圖片與所在欄位 */
export type CheckedAsset = { path: string; asset: ImageAsset };

const error = (path: string, message: string): CheckIssue => ({ level: "error", path, message });
const warning = (path: string, message: string): CheckIssue => ({
  level: "warning",
  path,
  message,
});
const blank = (s: string | null | undefined) => !s?.trim();

function versionIssues(releasedIn: string, facts: CheckFacts): CheckIssue[] {
  if (facts.releasedOn === null) return [warning("releasedIn", `${releasedIn} 版本沒有填實裝日期`)];
  if (facts.releasedOn > facts.today)
    return [warning("releasedIn", `${releasedIn} 版本 ${facts.releasedOn} 才實裝`)];
  return [];
}

function assetIssues(assets: CheckedAsset[], facts: CheckFacts): CheckIssue[] {
  const seen = new Set<string>();
  return assets.flatMap(({ path, asset }) => {
    if (seen.has(asset.target) || !facts.missingAssets.has(asset.target)) return [];
    seen.add(asset.target);
    return [error(path, `R2 還沒有圖片 ${asset.target}`)];
  });
}

const costAssets = (costs: { materialId: number }[], facts: CheckFacts): CheckedAsset[] =>
  costs.flatMap((c) => {
    const icon = facts.materialIcons.get(c.materialId);
    return icon ? [{ path: "costs", asset: itemAsset(icon) }] : [];
  });

/** 缺少的階段（1～max） */
const missingStages = (stages: number[], from: number, to: number) => {
  const have = new Set(stages);
  return Array.from({ length: to - from + 1 }, (_, i) => from + i).filter((s) => !have.has(s));
};

// ---------- 角色 ----------

const COMBAT_KINDS = [
  ["normal_attack", "普通攻擊"],
  ["elemental_skill", "元素戰技"],
  ["elemental_burst", "元素爆發"],
] as const;

export function characterCheckAssets(d: CharacterDraft, facts: CheckFacts): CheckedAsset[] {
  const portraits = (path: string, images: CharacterDraft["images"]) =>
    portraitAssetsOf(images)
      .filter((a) => !a.target.endsWith("/"))
      .map((asset) => ({ path, asset }));
  return [
    ...portraits("images", d.images),
    ...d.outfits.flatMap((o, i) => portraits(`outfits.${i}`, o.images)),
    ...d.abilities.flatMap((a, i) =>
      a.icon ? [{ path: `abilities.${i}.icon`, asset: skillAsset(a.icon) }] : [],
    ),
    ...costAssets(d.costs, facts),
  ];
}

export function checkCharacter(d: CharacterDraft, facts: CheckFacts): CheckIssue[] {
  const issues: CheckIssue[] = [];
  const text = d.i18n["zh-TW"];
  const lore = d.lore["zh-TW"];
  // 沒有元素的角色（例如 Manekin）本來就沒有命之座、天賦素材、故事與語音
  const full = d.element !== null;

  for (const [kind, label] of COMBAT_KINDS)
    if (!d.abilities.some((a) => a.kind === kind))
      issues.push(error(`abilities.${kind}`, `沒有${label}`));
  d.abilities.forEach((a, i) => {
    if (!a.icon) issues.push(error(`abilities.${i}.icon`, `「${a.i18n["zh-TW"].name}」沒有圖示`));
  });
  if (d.abilities.filter((a) => a.kind === "passive").length < 2)
    issues.push(error("abilities.passive", "固有天賦少於 2 個"));
  if (full) {
    const base = d.abilities.filter((a) => a.kind === "constellation" && !a.isEnhanced).length;
    if (base !== 6) issues.push(error("abilities.constellation", `命之座有 ${base} 個，應為 6 個`));
  }

  const stagesOf = (kind: "ascension" | "talent") =>
    d.costs.filter((c) => c.kind === kind).map((c) => c.stage);
  if (full) {
    const ascension = missingStages(stagesOf("ascension"), 1, 6);
    if (ascension.length)
      issues.push(error("costs", `角色突破缺少第 ${ascension.join("、")} 階的素材`));
    const talent = missingStages(stagesOf("talent"), 1, 9);
    if (talent.length)
      issues.push(
        error("costs", `天賦升級缺少升到 ${talent.map((s) => s + 1).join("、")} 級的素材`),
      );
  }
  const limitBreak = missingStages(stagesOf("ascension"), 7, 8);
  if (limitBreak.length)
    issues.push(warning("costs", `上限突破缺少第 ${limitBreak.join("、")} 階的素材`));

  if (!d.outfits.some((o) => o.isDefault)) issues.push(error("outfits", "沒有預設衣裝"));
  if (full) {
    if (!lore.stories.length) issues.push(error("lore.zh-TW.stories", "沒有故事"));
    if (!lore.voicelines.length) issues.push(error("lore.zh-TW.voicelines", "沒有語音"));
  }

  const optional = [
    ["i18n.zh-TW.title", "稱號", text.title],
    ["i18n.zh-TW.affiliation", "所屬", text.affiliation],
    ["i18n.zh-TW.region", "地區", text.region],
    ["i18n.zh-TW.constellationName", "命之座名稱", text.constellationName],
  ] as const;
  for (const [path, label, value] of optional)
    if (blank(value)) issues.push(warning(path, `沒有${label}`));
  if (d.birthMonth === null || d.birthDay === null) issues.push(warning("birthMonth", "沒有生日"));
  if (!text.voiceActors || Object.values(text.voiceActors).every(blank))
    issues.push(warning("i18n.zh-TW.voiceActors", "沒有配音員"));
  if (!d.releasedAt) issues.push(warning("releasedAt", "沒有實裝時間"));

  return [
    ...issues,
    ...versionIssues(d.releasedIn, facts),
    ...assetIssues(characterCheckAssets(d, facts), facts),
  ];
}

// ---------- 武器 ----------

export const weaponCheckAssets = (d: WeaponDraft, facts: CheckFacts): CheckedAsset[] => [
  ...weaponAssets(d.images)
    .filter((a) => !a.target.endsWith("/"))
    .map((asset, i) => ({ path: i === 0 ? "images.icon" : "images.gacha", asset })),
  ...costAssets(d.costs, facts),
];

export function checkWeapon(d: WeaponDraft, facts: CheckFacts): CheckIssue[] {
  const issues: CheckIssue[] = [];
  const text = d.i18n["zh-TW"];
  // 1～2 星武器沒有副詞條與特效；精煉數值可以沒有（特效沒有隨精煉變化的數值）
  if (d.rarity >= 3) {
    if (!d.substatType) issues.push(error("substatType", "沒有副詞條"));
    if (blank(text.effectName)) issues.push(error("i18n.zh-TW.effectName", "沒有特效名稱"));
    if (blank(text.effectDescription))
      issues.push(error("i18n.zh-TW.effectDescription", "沒有特效說明"));
  }
  const stages = missingStages(
    d.costs.map((c) => c.stage),
    1,
    d.rarity <= 2 ? 4 : 6,
  );
  if (stages.length) issues.push(warning("costs", `武器突破缺少第 ${stages.join("、")} 階的素材`));
  if (blank(text.story)) issues.push(warning("i18n.zh-TW.story", "沒有故事"));

  return [
    ...issues,
    ...versionIssues(d.releasedIn, facts),
    ...assetIssues(weaponCheckAssets(d, facts), facts),
  ];
}

// ---------- 聖遺物 ----------

export const artifactCheckAssets = (d: ArtifactDraft): CheckedAsset[] =>
  ARTIFACT_SLOTS.flatMap((slot) => {
    const icon = d.pieces[slot]?.icon;
    return icon ? [{ path: `pieces.${slot}.icon`, asset: relicAsset(icon) }] : [];
  });

export function checkArtifact(d: ArtifactDraft, facts: CheckFacts): CheckIssue[] {
  const issues: CheckIssue[] = [];
  const text = d.i18n["zh-TW"];
  const slots = ARTIFACT_SLOTS.filter((s) => d.pieces[s]);
  // 一般套裝有 5 個部位；「祭X之X」只有 1 個部位，只有 1 件套效果
  if (slots.length === 5) {
    if (blank(text.bonus2pc)) issues.push(error("i18n.zh-TW.bonus2pc", "沒有 2 件套效果"));
    if (blank(text.bonus4pc)) issues.push(error("i18n.zh-TW.bonus4pc", "沒有 4 件套效果"));
  } else if (slots.length === 1) {
    if (blank(text.bonus1pc)) issues.push(error("i18n.zh-TW.bonus1pc", "沒有 1 件套效果"));
  } else issues.push(error("pieces", `有 ${slots.length} 個部位，應為 5 個或只有 1 個`));

  for (const slot of slots) {
    const piece = d.pieces[slot]!.i18n["zh-TW"];
    if (blank(piece.description))
      issues.push(error(`pieces.${slot}.i18n.zh-TW.description`, `「${piece.name}」沒有簡介`));
    if (blank(piece.story))
      issues.push(warning(`pieces.${slot}.i18n.zh-TW.story`, `「${piece.name}」沒有故事`));
  }

  return [
    ...issues,
    ...versionIssues(d.releasedIn, facts),
    ...assetIssues(artifactCheckAssets(d), facts),
  ];
}
