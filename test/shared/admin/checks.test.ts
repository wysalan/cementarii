import assert from "node:assert/strict";
import { test } from "node:test";
import {
  type CheckFacts,
  checkArtifact,
  checkCharacter,
  checkWeapon,
} from "../../../shared/admin/checks";
import type { ArtifactDraft, CharacterDraft, WeaponDraft } from "../../../shared/admin/schemas";

const facts = (over: Partial<CheckFacts> = {}): CheckFacts => ({
  missingAssets: new Set(),
  materialIcons: new Map([[202, "UI_ItemIcon_202"]]),
  releasedOn: "2026-01-01",
  today: "2026-12-20",
  ...over,
});
const messages = (issues: { level: string; message: string }[], level: string) =>
  issues.filter((i) => i.level === level).map((i) => i.message);

const ability = (kind: string, sortOrder = 0, isEnhanced = false) => ({
  kind,
  sortOrder,
  isEnhanced,
  icon: `Skill_${kind}_${sortOrder}`,
  parameters: null,
  i18n: {
    "zh-TW": {
      name: `${kind}${sortOrder}`,
      description: "說明",
      labels: null,
      labelsByLevel: null,
    },
  },
});
const costs = (kind: string, to: number) =>
  Array.from({ length: to }, (_, i) => ({ kind, stage: i + 1, materialId: 202, count: 1 }));

function character(over: Partial<CharacterDraft> = {}): CharacterDraft {
  return {
    slug: "test",
    gameId: 1,
    status: "draft",
    element: "pyro",
    weaponType: "sword",
    bodyType: "girl",
    rarity: 5,
    association: "MONDSTADT",
    birthMonth: 1,
    birthDay: 1,
    stats: {} as CharacterDraft["stats"],
    images: {
      icon: "UI_AvatarIcon_Test",
      gacha: "UI_Gacha_AvatarImg_Test",
    } as CharacterDraft["images"],
    releasedIn: "1.0",
    releasedAt: "2020-09-28T02:00:00.000Z",
    enhancedIn: null,
    sourceRefs: {},
    i18n: {
      "zh-TW": {
        name: "測試",
        title: "稱號",
        description: "簡介",
        affiliation: "所屬",
        region: "地區",
        constellationName: "命之座",
        voiceActors: { zhCN: "a", ja: "b", en: "c", ko: "d" },
        glossary: null,
      },
    },
    lore: { "zh-TW": { stories: [{}], voicelines: [{}] } } as CharacterDraft["lore"],
    abilities: [
      ability("normal_attack"),
      ability("elemental_skill"),
      ability("elemental_burst"),
      ability("passive", 0),
      ability("passive", 1),
      ...Array.from({ length: 6 }, (_, i) => ability("constellation", i)),
    ] as CharacterDraft["abilities"],
    costs: [...costs("ascension", 8), ...costs("talent", 9)] as CharacterDraft["costs"],
    outfits: [{ isDefault: true, images: { icon: "", gacha: "" } }] as CharacterDraft["outfits"],
    ...over,
  };
}

test("角色：完整的資料沒有任何問題", () => {
  assert.deepEqual(checkCharacter(character(), facts()), []);
});

test("角色：缺技能、命之座、素材、故事是錯誤", () => {
  const d = character();
  d.abilities = d.abilities.filter((a) => a.kind !== "elemental_burst" && a.sortOrder !== 5);
  d.costs = d.costs.filter((c) => !(c.kind === "talent" && c.stage === 9));
  d.lore["zh-TW"].stories = [];
  assert.deepEqual(messages(checkCharacter(d, facts()), "error"), [
    "沒有元素爆發",
    "命之座有 5 個，應為 6 個",
    "天賦升級缺少升到 10 級的素材",
    "沒有故事",
  ]);
});

test("角色：沒有元素的角色跳過命之座、天賦素材、突破 1～6 階、故事與語音", () => {
  const d = character({ element: null });
  d.abilities = d.abilities.filter((a) => a.kind !== "constellation");
  d.costs = d.costs.filter((c) => c.kind === "ascension" && c.stage >= 7);
  d.lore = { "zh-TW": { stories: [], voicelines: [] } };
  assert.deepEqual(messages(checkCharacter(d, facts()), "error"), []);
});

test("角色：強化版命之座不算在 6 個裡", () => {
  const d = character();
  d.abilities.push(ability("constellation", 0, true) as CharacterDraft["abilities"][number]);
  assert.deepEqual(messages(checkCharacter(d, facts()), "error"), []);
});

test("角色：旅行者缺稱號、所屬、生日只是警告", () => {
  const d = character({ birthMonth: null, birthDay: null });
  d.i18n["zh-TW"].title = null;
  d.i18n["zh-TW"].affiliation = "";
  const issues = checkCharacter(d, facts());
  assert.deepEqual(messages(issues, "error"), []);
  assert.deepEqual(messages(issues, "warning"), ["沒有稱號", "沒有所屬", "沒有生日"]);
});

test("缺圖是錯誤，同一張圖只列一次；素材圖示也要檢查", () => {
  const d = character();
  const issues = checkCharacter(
    d,
    facts({ missingAssets: new Set(["skill-icon/Skill_passive_0", "item-icon/UI_ItemIcon_202"]) }),
  );
  assert.deepEqual(
    issues.map((i) => [i.level, i.path, i.message]),
    [
      ["error", "abilities.3.icon", "R2 還沒有圖片 skill-icon/Skill_passive_0"],
      ["error", "costs", "R2 還沒有圖片 item-icon/UI_ItemIcon_202"],
    ],
  );
});

test("版本還沒實裝或沒有日期是警告", () => {
  assert.deepEqual(
    messages(checkCharacter(character(), facts({ releasedOn: "2027-01-01" })), "warning"),
    ["1.0 版本 2027-01-01 才實裝"],
  );
  assert.deepEqual(messages(checkCharacter(character(), facts({ releasedOn: null })), "warning"), [
    "1.0 版本沒有填實裝日期",
  ]);
});

function weapon(over: Partial<WeaponDraft> = {}): WeaponDraft {
  return {
    id: 1,
    slug: "test",
    status: "draft",
    weaponType: "sword",
    rarity: 4,
    substatType: "FIGHT_PROP_ATTACK_PERCENT",
    stats: {} as WeaponDraft["stats"],
    refinementParams: [["1", "2", "3", "4", "5"]],
    images: {
      icon: "UI_EquipIcon_Test",
      gacha: "UI_Gacha_EquipIcon_Test",
    } as WeaponDraft["images"],
    releasedIn: "1.0",
    sourceRefs: {},
    i18n: {
      "zh-TW": {
        name: "劍",
        description: "簡介",
        effectName: "特效",
        effectDescription: "{0}",
        story: "故事",
      },
    },
    costs: Array.from({ length: 6 }, (_, i) => ({ stage: i + 1, materialId: 202, count: 1 })),
    ...over,
  };
}

test("武器：3 星以上要有副詞條與特效；精煉數值可以沒有", () => {
  assert.deepEqual(checkWeapon(weapon({ refinementParams: [] }), facts()), []);
  const d = weapon({ substatType: null });
  d.i18n["zh-TW"].effectDescription = null;
  assert.deepEqual(messages(checkWeapon(d, facts()), "error"), ["沒有副詞條", "沒有特效說明"]);
});

test("武器：1～2 星不檢查特效，素材只要 1～4 階；缺素材與故事是警告", () => {
  const d = weapon({ rarity: 2, substatType: null, costs: weapon().costs.slice(0, 3) });
  d.i18n["zh-TW"] = { ...d.i18n["zh-TW"], effectName: null, effectDescription: null, story: null };
  const issues = checkWeapon(d, facts());
  assert.deepEqual(messages(issues, "error"), []);
  assert.deepEqual(messages(issues, "warning"), ["武器突破缺少第 4 階的素材", "沒有故事"]);
});

const piece = (name: string) => ({
  icon: `UI_RelicIcon_${name}`,
  i18n: { "zh-TW": { name, description: "簡介", story: "故事" } },
});
function artifact(slots: string[], bonus: Partial<ArtifactDraft["i18n"]["zh-TW"]>): ArtifactDraft {
  return {
    id: 1,
    slug: "test",
    status: "draft",
    minRarity: 4,
    maxRarity: 5,
    releasedIn: "1.0",
    sourceRefs: {},
    i18n: { "zh-TW": { name: "套裝", bonus1pc: null, bonus2pc: null, bonus4pc: null, ...bonus } },
    pieces: Object.fromEntries(slots.map((s) => [s, piece(s)])),
  };
}
const FIVE = ["flower", "plume", "sands", "goblet", "circlet"];

test("聖遺物：5 件要有 2、4 件套效果；1 件要有 1 件套效果；其他件數是錯誤", () => {
  assert.deepEqual(checkArtifact(artifact(FIVE, { bonus2pc: "a", bonus4pc: "b" }), facts()), []);
  assert.deepEqual(checkArtifact(artifact(["circlet"], { bonus1pc: "a" }), facts()), []);
  assert.deepEqual(messages(checkArtifact(artifact(FIVE, { bonus2pc: "a" }), facts()), "error"), [
    "沒有 4 件套效果",
  ]);
  assert.deepEqual(messages(checkArtifact(artifact(["flower", "plume"], {}), facts()), "error"), [
    "有 2 個部位，應為 5 個或只有 1 個",
  ]);
});

test("聖遺物：部位沒有簡介是錯誤，沒有故事是警告", () => {
  const d = artifact(FIVE, { bonus2pc: "a", bonus4pc: "b" });
  d.pieces.sands!.i18n["zh-TW"].description = null;
  d.pieces.goblet!.i18n["zh-TW"].story = "";
  const issues = checkArtifact(d, facts());
  assert.deepEqual(messages(issues, "error"), ["「sands」沒有簡介"]);
  assert.deepEqual(messages(issues, "warning"), ["「goblet」沒有故事"]);
});
