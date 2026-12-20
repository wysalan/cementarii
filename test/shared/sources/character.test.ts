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
  assert.equal(inferVersion(versions, new Date("2026-01-01T00:00:00Z")), "5.3");
  assert.equal(inferVersion(versions, new Date("2020-01-01T00:00:00Z")), null);
});
