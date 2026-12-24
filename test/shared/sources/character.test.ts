import assert from "node:assert/strict";
import { test } from "node:test";
import { appendTalentQuote, inferVersion, releasedAtOf } from "../../../shared/sources/character";

test("技能引言：合併 Yatta 獨立欄位並保留引言內的換行", () => {
  assert.equal(
    appendTalentQuote("描述", "\\n\\n<i>第一行\\n第二行</i>"),
    "描述\n\n<em>第一行\n第二行</em>",
  );
});

test("技能引言：不重複附加舊版引言，缺少引言時保留原文", () => {
  const original = "描述\n\n<em>原有引言</em>";
  assert.equal(appendTalentQuote(original, "<i>原有引言</i>"), original);
  assert.equal(appendTalentQuote("描述", null), "描述");
});

const versions = [
  { version: "5.3", releasedOn: "2025-01-01" },
  { version: "5.2", releasedOn: "2024-11-20" },
  { version: "5.4", releasedOn: null },
];

test("inferVersion：取實裝時間之前最新開始的版本", () => {
  assert.equal(inferVersion(versions, new Date("2024-12-15T00:00:00Z")), "5.2");
  assert.equal(inferVersion(versions, new Date("2025-01-10T00:00:00Z")), "5.3");
});

test("inferVersion：比更新日早一天實裝的仍算新版本", () => {
  assert.equal(inferVersion(versions, new Date("2024-12-30T22:00:00Z")), "5.3");
});

test("inferVersion：沒有填更新日的版本不會被選到，比所有版本都早時回傳 null", () => {
  assert.equal(inferVersion(versions, new Date("2025-01-20T00:00:00Z")), "5.3");
  assert.equal(inferVersion(versions, new Date("2020-01-01T00:00:00Z")), null);
});

test("inferVersion：實裝時間離最新版本開始超過 35 天時，視為版本還沒加進資料表", () => {
  const versions = [
    { version: "7.1", releasedOn: "2026-09-23" },
    { version: "7.2", releasedOn: "2026-11-04" },
  ];
  assert.equal(inferVersion(versions, new Date("2026-11-25T10:00:00Z")), "7.2");
  assert.equal(inferVersion(versions, new Date("2026-12-14T22:00:00Z")), null);
});

test("releasedAtOf：上半實裝的記成更新日前一天，換成更新日 06:00", () => {
  const v = [{ version: "7.0", releasedOn: "2026-08-12" }];
  const expected = new Date("2026-08-12T06:00:00+08:00");
  assert.deepEqual(releasedAtOf(v, "7.0", new Date("2026-08-11T05:00:00+08:00")), expected);
  assert.deepEqual(releasedAtOf(v, "7.0", new Date("2026-08-11T06:00:00+08:00")), expected);
  assert.deepEqual(releasedAtOf(v, "7.0", new Date("2026-08-12T10:00:00+08:00")), expected);
});

test("releasedAtOf：下半實裝的換成之前最近的 18:00", () => {
  const v = [{ version: "6.6", releasedOn: "2026-05-20" }];
  const expected = new Date("2026-06-09T18:00:00+08:00");
  assert.deepEqual(releasedAtOf(v, "6.6", new Date("2026-06-09T23:00:00+08:00")), expected);
  assert.deepEqual(releasedAtOf(v, "6.6", new Date("2026-06-10T00:00:00+08:00")), expected);
  assert.deepEqual(releasedAtOf(v, "6.6", new Date("2026-06-10T10:00:00+08:00")), expected);
});

test("releasedAtOf：沒有 Yatta 時間時是更新日 06:00，版本沒有更新日時照原樣回傳", () => {
  const v = [
    { version: "7.0", releasedOn: "2026-08-12" },
    { version: "7.4", releasedOn: null },
  ];
  assert.deepEqual(releasedAtOf(v, "7.0", null), new Date("2026-08-12T06:00:00+08:00"));
  const at = new Date("2027-01-26T05:00:00+08:00");
  assert.equal(releasedAtOf(v, "7.4", at), at);
  assert.equal(releasedAtOf(v, null, at), at);
});
