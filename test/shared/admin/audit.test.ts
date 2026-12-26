import assert from "node:assert/strict";
import { test } from "node:test";
import { auditQuery, auditRange } from "../../../shared/admin/audit";

test("修改紀錄可依操作及操作人篩選，只接受已定義的操作", () => {
  const parsed = auditQuery.parse({ action: "publish", actor: " user@example.com " });
  assert.equal(parsed.actor, "user@example.com");
  assert.equal(parsed.action, "publish");
  assert.equal(auditQuery.safeParse({ action: "other" }).success, false);
});

test("修改紀錄日期範圍包含台灣時間整個結束日，支援跨年和單邊篩選", () => {
  const range = auditRange("2026-12-31", "2026-12-31");
  assert.equal(range.since?.toISOString(), "2026-12-30T16:00:00.000Z");
  assert.equal(range.until?.toISOString(), "2026-12-31T16:00:00.000Z");
  assert.equal(auditRange(undefined, "2024-02-29").since, undefined);
  assert.equal(auditRange("2026-01-01").until, undefined);
});

test("修改紀錄拒絕不合法日期、顛倒的起訖及無效分頁，保留既有單筆查詢", () => {
  for (const query of [
    { from: "2026-02-29" },
    { to: "2026-04-31" },
    { from: "2026-01-02", to: "2026-01-01" },
    { offset: "-1" },
    { limit: "201" },
  ])
    assert.equal(auditQuery.safeParse(query).success, false);
  assert.deepEqual(auditQuery.parse({ entity: "versions", id: "6.4" }), {
    entity: "versions",
    id: "6.4",
    limit: 50,
    offset: 0,
  });
});
