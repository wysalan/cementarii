import assert from "node:assert/strict";
import { test } from "node:test";
import {
  applySuggestions,
  diffItems,
  matchItems,
  suggestFields,
  type SourceId,
} from "../../../shared/sources/suggest";

// 文字以 HoYoWiki 優先，其他以 Yatta 優先
const priority = (path: string): SourceId[] =>
  path.startsWith("i18n.") ? ["hoyowiki", "yatta"] : ["yatta", "hoyowiki"];

test("新增武器匯入時只將非預設值標為差異，編輯既有武器仍正常比對", () => {
  const defaults = {
    id: 0,
    weaponType: "sword",
    rarity: 4,
    stats: { base: { attack: 0 }, promotions: [{ maxLevel: 20, attack: 0 }] },
  };
  const current = structuredClone(defaults);
  current.weaponType = "bow";
  const yatta = {
    id: 13501,
    weaponType: "polearm",
    rarity: 5,
    stats: { base: { attack: 48 }, promotions: [{ maxLevel: 20, attack: 31 }] },
  };
  const fields = suggestFields(current, { yatta }, priority, "", defaults);
  assert.deepEqual(
    fields.filter((f) => f.status === "differ").map((f) => f.path),
    ["weaponType"],
  );
  assert.deepEqual(applySuggestions(current, fields), yatta);
  assert.ok(suggestFields(current, { yatta }, priority).every((f) => f.status === "differ"));
});

test("空欄位標成 fill，有值但不同的標成 differ，相同的不列出", () => {
  const current = { rarity: 5, icon: "", i18n: { "zh-TW": { name: "七七", title: "舊稱號" } } };
  const result = suggestFields(
    current,
    {
      yatta: {
        rarity: 5,
        icon: "UI_AvatarIcon_Qiqi",
        i18n: { "zh-TW": { name: "七七", title: "凍凍回魂夜" } },
      },
    },
    priority,
  );
  assert.deepEqual(
    result.map((s) => [s.path, s.status, s.pick]),
    [
      ["icon", "fill", "yatta"],
      ["i18n.zh-TW.title", "differ", "yatta"],
    ],
  );
});

test("依欄位的優先來源選出預設值", () => {
  const result = suggestFields(
    { rarity: 4, i18n: { "zh-TW": { name: "" } } },
    {
      yatta: { rarity: 5, i18n: { "zh-TW": { name: "Yatta 名稱" } } },
      hoyowiki: { rarity: 3, i18n: { "zh-TW": { name: "HoYoWiki 名稱" } } },
    },
    priority,
  );
  const byPath = Object.fromEntries(result.map((s) => [s.path, s]));
  assert.equal(byPath.rarity!.pick, "yatta");
  assert.equal(byPath["i18n.zh-TW.name"]!.pick, "hoyowiki");
  assert.deepEqual(byPath["i18n.zh-TW.name"]!.values, {
    yatta: "Yatta 名稱",
    hoyowiki: "HoYoWiki 名稱",
  });
});

test("優先來源沒有這個欄位時改用其他來源", () => {
  const [s] = suggestFields(
    { i18n: { "zh-TW": { region: null } } },
    {
      yatta: { i18n: { "zh-TW": { region: "璃月" } } },
    },
    priority,
  );
  assert.equal(s!.pick, "yatta");
});

test("來源是空的、目前有值時不列出，避免清掉既有內容", () => {
  const result = suggestFields(
    { description: "既有說明", sources: ["採集"] },
    { yatta: { description: "", sources: [] } },
    priority,
  );
  assert.deepEqual(result, []);
});

test("陣列整個視為一個欄位", () => {
  const [s] = suggestFields({ tags: ["a", "b"] }, { yatta: { tags: ["a", "c"] } }, priority);
  assert.equal(s!.path, "tags");
  assert.deepEqual(s!.values.yatta, ["a", "c"]);
});

test("物件的鍵順序不同視為相同", () => {
  assert.deepEqual(
    suggestFields({ stats: { hp: 1, atk: 2 } }, { yatta: { stats: { atk: 2, hp: 1 } } }, priority),
    [],
  );
});

test("目前沒有資料（新增）時逐欄填入", () => {
  const result = suggestFields(
    undefined,
    { yatta: { id: 1, i18n: { "zh-TW": { name: "新角色" } } } },
    priority,
  );
  assert.deepEqual(
    result.map((s) => [s.path, s.status]),
    [
      ["id", "fill"],
      ["i18n.zh-TW.name", "fill"],
    ],
  );
});

test("套用預設值，也可以逐欄改選或維持目前的值", () => {
  const current = { rarity: 4, icon: "", i18n: { "zh-TW": { name: "舊名稱" } } };
  const suggestions = suggestFields(
    current,
    {
      yatta: { rarity: 5, icon: "UI_Icon", i18n: { "zh-TW": { name: "Yatta 名稱" } } },
      hoyowiki: { i18n: { "zh-TW": { name: "HoYoWiki 名稱" } } },
    },
    priority,
  );
  assert.deepEqual(applySuggestions(current, suggestions), {
    rarity: 5,
    icon: "UI_Icon",
    i18n: { "zh-TW": { name: "HoYoWiki 名稱" } },
  });
  assert.deepEqual(
    applySuggestions(current, suggestions, { rarity: undefined, "i18n.zh-TW.name": "yatta" }),
    { rarity: 4, icon: "UI_Icon", i18n: { "zh-TW": { name: "Yatta 名稱" } } },
  );
  // 原本的資料不會被修改
  assert.equal(current.rarity, 4);
});

type Line = { title: string; text: string };
const title = (l: Line) => l.title;
const text = (l: Line) => l.text;

test("陣列項目先以標題對應，同標題依出現順序配對", () => {
  const current = [
    { title: "閒聊", text: "a" },
    { title: "閒聊", text: "b" },
  ];
  const generated = [
    { title: "閒聊", text: "a" },
    { title: "閒聊", text: "b2" },
  ];
  assert.deepEqual(matchItems(current, generated, title, text), [0, 1]);
});

test("標題對應不到時以內容對應，再對應不到的是新項目", () => {
  const current = [
    { title: "關於「木偶」…", text: "研究" },
    { title: "早安", text: "早" },
  ];
  const generated = [
    { title: "早安", text: "早" },
    { title: "關於「木偶」·研究", text: "研究" },
    { title: "晚安", text: "晚" },
  ];
  const match = matchItems(current, generated, title, text);
  assert.deepEqual(match, [1, 0, undefined]);
  assert.deepEqual(
    diffItems(current, generated, match).map((c) => [c.index, c.status]),
    [
      [1, "changed"],
      [2, "new"],
    ],
  );
});

test("已經對應到的項目不會被內容對應重複使用", () => {
  const current = [{ title: "A", text: "同樣的內容" }];
  const generated = [
    { title: "A", text: "同樣的內容" },
    { title: "B", text: "同樣的內容" },
  ];
  assert.deepEqual(matchItems(current, generated, title, text), [0, undefined]);
});
