import assert from "node:assert/strict";
import { test } from "node:test";
import { listQuery } from "../../../shared/admin/schemas";

test("後台列表可合併屬性、版本與分頁條件", () => {
  const input = {
    q: " 303 ",
    category: "none",
    status: "draft",
    rarity: "5",
    weaponType: "sword",
    bodyType: "girl",
    enhanced: "yes",
    releasedIn: "1.0",
    page: "2",
  };
  assert.deepEqual(listQuery.parse(input), {
    ...input,
    q: "303",
    rarity: 5,
    page: 2,
    pageSize: 50,
  });
  for (const sources of ["missing", "empty", "known"])
    assert.equal(listQuery.parse({ sources }).sources, sources);
  assert.equal(listQuery.parse({ enhanced: "no" }).enhanced, "no");
  assert.equal(listQuery.parse({}).enhanced, undefined);
});
test("後台列表拒絕無效的篩選值", () => {
  for (const filter of [
    { weaponType: "axe" },
    { rarity: "0" },
    { rarity: "6" },
    { sources: "all" },
    { bodyType: "none" },
    { enhanced: "unknown" },
    { releasedIn: "v1" },
    { from: "2026-02-29" },
    { dated: "unknown" },
  ]) {
    assert.equal(listQuery.safeParse(filter).success, false);
  }
});
