import assert from "node:assert/strict";
import { test } from "node:test";
import { moveAbilityGroup, moveVisible, loreRowKey } from "../../../app/utils/loreOrder";
test("移動固有天賦或命之座保留順位範圍，加強版與原版同步且不影響其他種類", () => {
  for (const kind of ["passive", "constellation"]) {
    const rows = [
      { kind, sortOrder: 1, isEnhanced: false },
      { kind: "elemental_skill", sortOrder: 0, isEnhanced: false },
      { kind, sortOrder: 3, isEnhanced: false },
      { kind, sortOrder: 1, isEnhanced: true },
      { kind, sortOrder: 4, isEnhanced: false },
      { kind: kind === "passive" ? "constellation" : "passive", sortOrder: 1, isEnhanced: false },
    ];
    const before = structuredClone(rows);
    moveAbilityGroup(rows, kind, 1, 4);
    assert.deepEqual(
      rows.map((r) => r.sortOrder),
      [4, 0, 1, 4, 3, 1],
    );
    moveAbilityGroup(rows, kind, 4, 1);
    assert.deepEqual(rows, before);
    moveAbilityGroup(rows, kind, 1, 99);
    assert.deepEqual(rows, before);
  }
});

test("篩選語音後拖曳或上下移動只重排顯示中的項目，展開狀態跟隨項目", () => {
  const rows = [{ id: 1 }, { id: 2 }, { id: 3 }, { id: 4 }];
  const key = loreRowKey();
  const first = key(rows[0]!);
  moveVisible(rows, [0, 2, 3], 0, 3);
  assert.deepEqual(
    rows.map((r) => r.id),
    [3, 2, 4, 1],
  );
  assert.equal(key(rows[3]!), first);
  moveVisible(rows, [0, 2, 3], 3, 2);
  assert.deepEqual(
    rows.map((r) => r.id),
    [3, 2, 1, 4],
  );
});
