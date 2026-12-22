import assert from "node:assert/strict";
import { test } from "node:test";
import { moveVisible, loreRowKey } from "../../../app/utils/loreOrder";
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
