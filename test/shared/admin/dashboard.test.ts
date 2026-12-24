import assert from "node:assert/strict";
import { test } from "node:test";
import { missingCharacterData } from "../../../shared/admin/dashboard";

import { resolveLink, unusedGlossaryEntries } from "../../../shared/sources/glossary";

test("名詞別名忽略目標名稱前後的空白，空白目標不遮蔽其他對應", () => {
  const glossary = {
    linkToEffect: { 榮勳: " " },
    linkToPassive: { 榮勳: "　煌夜的明威 " },
  };
  const types = new Map([["煌夜的明威", "passive"]]);
  assert.deepEqual(resolveLink("榮勳", types, glossary), ["passive", "煌夜的明威"]);
});

test("名詞說明依別名追蹤巢狀效果，排除未被引用的循環與被技能名稱遮蔽的效果", () => {
  const unused = unusedGlossaryEntries(
    {
      linkToEffect: { 月: "月光", 星: "星光" },
      relatedEffects: { 月光: "{LINK}明亮{/LINK}", 明亮: "", 星光: "{LINK}星{/LINK}", 映月: "" },
    },
    [
      {
        kind: "elemental_skill",
        name: "映月",
        description: "{LINK}「月」{/LINK} {LINK}映月{/LINK}",
      },
    ],
  );
  assert.deepEqual([...unused.get("relatedEffects")!], ["星光", "映月"]);
  assert.deepEqual([...unused.get("linkToEffect")!], ["星"]);
});

const skill = {
  kind: "elemental_skill",
  name: "映月",
  description: "<em>「月明」</em>",
  isEnhanced: false,
} as const;
test("首頁只檢查戰技和爆發結尾的引言，空白與只有標籤的引言仍須補齊", () => {
  const { quotes } = missingCharacterData(
    [
      skill,
      { ...skill, description: "<em>註記</em>\n<em> </em>", isEnhanced: true },
      { ...skill, kind: "elemental_burst", name: "月影", description: "<em><br></em>" },
      { ...skill, kind: "passive", description: "" },
      { ...skill, name: "滿月", description: "沒有引言" },
    ],
    null,
  );
  assert.deepEqual(quotes, ["元素戰技（強化） · 映月", "元素爆發 · 月影", "元素戰技 · 滿月"]);
});

test("首頁名詞比對支援顏色、引號、直接名稱、別名與巢狀效果，列出失效目標並去重", () => {
  const description = [
    "映月",
    "<color=#FFFFFF00>「月」</color>",
    "月光",
    "消失的技能",
    "遺漏",
    "遺漏",
  ]
    .map((s) => `{LINK}${s}{/LINK}`)
    .join("");
  const { links } = missingCharacterData([{ ...skill, description }], {
    relatedEffects: { 月光: "{LINK}缺少的效果{/LINK}{LINK}別名{/LINK}" },
    linkToEffect: { 月: "月光", 別名: "不存在" },
    linkToTalent: { 消失的技能: "失效" },
  });
  assert.deepEqual(links, ["消失的技能", "遺漏", "缺少的效果", "別名"]);
  assert.deepEqual(
    missingCharacterData([{ ...skill, description: "{LINK}缺少{/LINK}" }], null).links,
    ["缺少"],
  );
});
