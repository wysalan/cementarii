import assert from "node:assert/strict";
import { test } from "node:test";
import { applyGender, parseStoryContent, parseTalentAttributes } from "../../../app/utils/parser";

function valueOf(format: string, value: number) {
  const ability = { labels: [`標籤|{param1:${format}}秒`], parameters: { param1: [value] } };
  return parseTalentAttributes(ability as never, 1)[0]!.value;
}

// 預期值是在遊戲內實際看到的字樣（班尼特、納西妲、雷電將軍、杜林）
test("天賦數值的格式與遊戲內一致", () => {
  assert.equal(valueOf("F1", 15), "15.0秒");
  assert.equal(valueOf("F1", 13.5), "13.5秒");
  assert.equal(valueOf("F2", 0.4464), "0.45秒");
  assert.equal(valueOf("F2", 9.0288), "9.03秒");
  assert.equal(valueOf("F2", 0.2), "0.20秒");
  assert.equal(valueOf("I", 1477.1501), "1,477秒");
  assert.equal(valueOf("P", 2.6144), "261%秒");
  assert.equal(valueOf("P", 4.656), "466%秒");
  assert.equal(valueOf("P", 1.12), "112%秒");
  assert.equal(valueOf("F1P", 1.13434), "113.4%秒");
  assert.equal(valueOf("F1P", 0.410048), "41.0%秒");
  assert.equal(valueOf("F1P", 0.44548), "44.5%秒");
  assert.equal(valueOf("F2P", 0.12), "12.00%秒");
  assert.equal(valueOf("F2P", 0.003), "0.30%秒");
});

test("有每級格式時依等級挑選，沒有時用 labels", () => {
  const ability = {
    labels: ["一段蓄力傷害|{param2:F1P}+{param3:F1P}"],
    labelsByLevel: [
      ["一段蓄力傷害|{param2:F1P}+{param3:F1P}"],
      ["一段蓄力傷害|{param2:P}+{param3:P}"],
    ],
    parameters: { param2: [0.84, 1.596], param3: [0.92, 1.748] },
  };
  assert.equal(parseTalentAttributes(ability as never, 1)[0]!.value, "84.0%+92.0%");
  assert.equal(parseTalentAttributes(ability as never, 2)[0]!.value, "160%+175%");
  const single = { ...ability, labelsByLevel: null };
  assert.equal(parseTalentAttributes(single as never, 2)[0]!.value, "159.6%+174.8%");
});

test("編輯共用屬性時即時預覽名稱與格式，保留該等級的自訂設定", () => {
  const ability = {
    labels: ["傷害|{param1:P}"],
    labelsByLevel: [["傷害|{param1:P}"], ["分級傷害|{param1:P}"]],
    parameters: { param1: [0.1, 0.425] },
  };
  const preview = () => parseTalentAttributes(ability as never, 2, "shared");
  assert.equal(preview()[0]!.text, "傷害");
  ability.labels[0] = "蓄力傷害|{param1:F1P}";
  assert.deepEqual(preview(), [{ text: "蓄力傷害", value: "42.5%" }]);
  assert.equal(parseTalentAttributes(ability as never, 2)[0]!.text, "分級傷害");
});

test("性別標記依玩家性別取代，不限用字與順序", () => {
  assert.equal(parseStoryContent("{F#妳}{M#你}好", "", "male"), "你好");
  assert.equal(parseStoryContent("{F#妳}{M#你}好", "", "female"), "妳好");
  assert.equal(parseStoryContent("{M#他}{F#她}來了", "", "female"), "她來了");
  assert.equal(parseStoryContent("{M#他}{F#她}來了", "", "male"), "他來了");
  assert.equal(parseStoryContent("#{F#妳}{M#你}好\n{NICKNAME}", "空", "male"), "你好<br>空");
});

test("applyGender 處理技能名稱與空值", () => {
  const name = "#「{F#妳}{M#你}將成為我們新的家人…」";
  assert.equal(applyGender(name, "female"), "「妳將成為我們新的家人…」");
  assert.equal(applyGender(name, "male"), "「你將成為我們新的家人…」");
  assert.equal(applyGender("沒有標記", "male"), "沒有標記");
  assert.equal(applyGender(null, "male"), "");
});
