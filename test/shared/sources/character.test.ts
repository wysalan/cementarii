import assert from "node:assert/strict";
import { test } from "node:test";
import { inferVersion } from "../../../shared/sources/character";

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
