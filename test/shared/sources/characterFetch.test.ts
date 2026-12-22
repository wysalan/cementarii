import assert from "node:assert/strict";
import { test } from "node:test";
import { fetchContext, optionalTalentQuotes } from "../../../shared/sources/adapters";
import type { CharacterDraft } from "../../../shared/admin/schemas";
import {
  applyCharacterFetch,
  defaultChoice,
  fillFrom,
  planCharacterFetch,
} from "../../../shared/sources/characterFetch";

const ability = (
  kind: CharacterDraft["abilities"][number]["kind"],
  sortOrder: number,
  description: string,
) => ({
  kind,
  sortOrder,
  isEnhanced: false,
  icon: null,
  parameters: null,
  i18n: {
    "zh-TW": { name: `${kind}${sortOrder}`, description, labels: null, labelsByLevel: null },
  },
});

const outfit = (outfitId: number, isDefault: boolean, releasedIn: string | null) => ({
  outfitId,
  variant: "default",
  isDefault,
  images: { icon: `icon${outfitId}`, gacha: `gacha${outfitId}` },
  releasedIn,
  i18n: { "zh-TW": { name: `衣裝${outfitId}`, description: null } },
});

function character(): CharacterDraft {
  return {
    slug: "qiqi",
    gameId: 10000035,
    status: "published",
    element: "cryo",
    weaponType: "sword",
    bodyType: "loli",
    rarity: 5,
    association: "ASSOC_LIYUE",
    birthMonth: 3,
    birthDay: 3,
    stats: {
      base: { hp: 1, attack: 1, defense: 1, ascensionStat: 0 },
      curves: { hp: "a", attack: "b", defense: "c" },
      ascensionStat: "FIGHT_PROP_HEAL_ADD",
      promotions: [],
    } as unknown as CharacterDraft["stats"],
    images: { icon: "UI_AvatarIcon_Qiqi", gacha: "UI_Gacha_AvatarImg_Qiqi" },
    releasedIn: "1.0",
    releasedAt: null,
    enhancedIn: null,
    sourceRefs: {},
    i18n: {
      "zh-TW": {
        name: "七七",
        title: "凍凍回魂夜",
        description: "舊簡介",
        affiliation: "不卜廬",
        region: "璃月",
        constellationName: "三清鈴座",
        voiceActors: null,
        glossary: null,
      },
    },
    lore: {
      "zh-TW": {
        stories: [{ title: "角色詳細", text: "內容" }],
        voicelines: [{ type: "friendship", title: "初次見面…", text: "七七" }],
      },
    },
    abilities: [ability("passive", 1, "手動修改的描述"), ability("passive", 2, "不變")],
    costs: [],
    outfits: [outfit(203500, true, "1.0"), outfit(203501, false, "4.3")],
  };
}

test("HoYoWiki 下載或解析失敗時，引言留空並附上警告", async () => {
  for (const load of [
    async () => {
      throw new Error("離線");
    },
    async () => ({ page: { modules: [{ components: [{ component_id: "talent", data: "{" }] }] } }),
  ]) {
    const ctx = fetchContext({ hoyowiki: "42" }, "qiqi", async () => []);
    const cached = ctx.once("hoyowiki:42", load);
    const notes: string[] = [];
    assert.equal((await optionalTalentQuotes(ctx, "42", notes)).size, 0);
    assert.match(notes[0]!, /HoYoWiki 技能引言/);
    await cached.catch(() => {});
  }
});

test("更新同名技能時保留缺少的引言，有取得新引言時採用新內容", () => {
  const draft = character();
  draft.abilities = [ability("elemental_skill", 1, "原說明\n\n<em>原引言</em>")];
  for (const quote of ["", "新引言"]) {
    const incoming = ability("elemental_skill", 1, "新說明" + (quote ? "\n\n<em>新引言</em>" : ""));
    const plan = planCharacterFetch(draft, { yatta: { abilities: [incoming] } });
    const next = applyCharacterFetch(draft, plan, defaultChoice(plan));
    assert.equal(
      next.abilities[0]!.i18n["zh-TW"].description,
      `新說明\n\n<em>${quote || "原引言"}</em>`,
    );
  }
});

test("fillFrom：來源是空的、目前有值時保留目前的值", () => {
  assert.deepEqual(fillFrom({ a: "手動", b: 1, c: { d: "x" } }, { a: null, b: 2, c: { d: "" } }), {
    a: "手動",
    b: 2,
    c: { d: "x" },
  });
});

test("比對：一樣的不列出，新項目與內容不同的項目分開列出", () => {
  const current = character();
  const yatta = structuredClone(current);
  yatta.i18n["zh-TW"].description = "新簡介";
  yatta.abilities = [
    ability("passive", 1, "來源的描述"),
    ability("passive", 2, "不變"),
    ability("passive", 3, "新天賦"),
  ];
  // 來源沒有非預設衣裝的實裝版本：不算不同
  yatta.outfits = [outfit(203500, true, "1.0"), outfit(203501, false, null)];
  yatta.lore["zh-TW"].voicelines.push({ type: "friendship", title: "閒聊·冷", text: "冷" });

  const plan = planCharacterFetch(current, { yatta });
  assert.deepEqual(
    plan.fields.map((f) => f.path),
    ["i18n.zh-TW.description"],
  );
  assert.deepEqual(
    plan.abilities.map((a) => [a.key, a.status]),
    [
      ["passive:1:false", "changed"],
      ["passive:3:false", "new"],
    ],
  );
  assert.equal(plan.outfits.length, 0);
  assert.equal(plan.voicelines.items.length, 1);
  assert.equal(plan.stories.items.length, 0);
});

test("套用：沒勾的項目維持目前，目前才有的項目保留，依順序排列", () => {
  const current = character();
  current.abilities.push(ability("constellation", 1, "只有資料庫有"));
  const yatta = structuredClone(character());
  yatta.i18n["zh-TW"].description = "新簡介";
  yatta.abilities = [ability("passive", 1, "來源的描述"), ability("passive", 3, "新天賦")];
  yatta.outfits = [outfit(203500, false, "1.0"), outfit(203502, true, null)];

  const plan = planCharacterFetch(current, { yatta });
  const choice = defaultChoice(plan);
  choice.abilities.delete("passive:1:false");
  choice.fields["i18n.zh-TW.description"] = undefined;
  const next = applyCharacterFetch(current, plan, choice);

  assert.equal(next.i18n["zh-TW"].description, "舊簡介");
  assert.deepEqual(
    next.abilities.map((a) => [a.kind, a.sortOrder, a.i18n["zh-TW"].description]),
    [
      ["passive", 1, "手動修改的描述"],
      ["passive", 2, "不變"],
      ["passive", 3, "新天賦"],
      ["constellation", 1, "只有資料庫有"],
    ],
  );
  // 來源的預設衣裝換了：其他衣裝不再是預設；來源沒有的衣裝保留
  assert.deepEqual(
    next.outfits.map((o) => [o.outfitId, o.isDefault, o.releasedIn]),
    [
      [203500, false, "1.0"],
      [203501, false, "4.3"],
      [203502, true, null],
    ],
  );
  // 原本的資料不被修改
  assert.equal(current.abilities.length, 3);
});
