import assert from "node:assert/strict";
import { test } from "node:test";
import { refinementOf, weaponGachaOf, withoutGender } from "../../../shared/sources/weapon";

const c = (s: string) => `<color=#99FFFFFF>${s}</color>`;

test("refinementOf：數值換成參數，固定文字以 R5 為準", () => {
  const texts = ["16%", "20%", "24%", "28%", "32%"].map(
    (v, i) => `${i === 0 ? "攻擊力提升" : "攻擊力提高"}${c(v)}，持續${c("8")}秒`,
  );
  assert.deepEqual(refinementOf(texts), {
    template: `攻擊力提高${c("{0}")}，持續${c("{1}")}秒`,
    params: [
      ["16%", "20%", "24%", "28%", "32%"],
      ["8", "8", "8", "8", "8"],
    ],
  });
});

test("refinementOf：各階相同且不含數字的標色文字保留原文", () => {
  const texts = Array.from({ length: 5 }, () => `${c("僅在以下平臺生效：")}效果`);
  assert.deepEqual(refinementOf(texts), { template: texts[0], params: [] });
});

test("refinementOf：只有 R1 的武器沿用到 R5", () => {
  assert.deepEqual(refinementOf([`提升${c("10%")}`])?.params, [Array(5).fill("10%")]);
});

test("refinementOf：各階標色數量不同時回傳 null", () => {
  const texts = [`提升${c("16%")}`, ...Array(4).fill(`${c("每")}提升${c("20%")}`)];
  assert.equal(refinementOf(texts), null);
});

test("withoutGender 取男性版本、去掉開頭的 #", () => {
  assert.equal(withoutGender("#{F#她}{M#他}的劍"), "他的劍");
});

test("weaponGachaOf", () => {
  assert.equal(weaponGachaOf("UI_EquipIcon_Sword_Zephyrus"), "UI_Gacha_EquipIcon_Sword_Zephyrus");
});
