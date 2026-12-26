import assert from "node:assert/strict";
import { test } from "node:test";
import { yattaMaterialCategory, yattaMaterialOf } from "../../../shared/sources/yatta";

test("yattaMaterialCategory：區域特產與已知類型對應到資料庫的 category，其他為 undefined", () => {
  assert.equal(yattaMaterialCategory("至冬區域特產"), "EXCHANGE");
  assert.equal(yattaMaterialCategory("武器突破素材"), "AVATAR_MATERIAL");
  assert.equal(yattaMaterialCategory("角色經驗素材"), "EXP_FRUIT");
  assert.equal(yattaMaterialCategory("通用貨幣"), "ADSORBATE");
  assert.equal(yattaMaterialCategory("限定祈願道具"), "CONSUME");
  assert.equal(yattaMaterialCategory("武器強化素材"), undefined);
});

test("yattaMaterialOf：去掉含性別文字的說明開頭的 #，保留 {F#妳}{M#你}", () => {
  const m = yattaMaterialOf(113003, {
    type: "角色培養素材",
    rank: 5,
    icon: "UI_ItemIcon_113003",
    name: "東風之翎",
    description: "#取下的一枚翎羽。\\n舊主對{F#妳}{M#你}的賞識",
  });
  assert.equal(m.description, "取下的一枚翎羽。\n舊主對{F#妳}{M#你}的賞識");
});
