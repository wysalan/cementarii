import assert from "node:assert/strict";
import { test } from "node:test";
import { diffDetailed, diffValues } from "../../../shared/admin/diff";

test("diffValues 把陣列整個比較，diffDetailed 只列出長度相同的陣列中不同的位置", () => {
  const before = {
    stats: [
      { hp: 1, atk: 2 },
      { hp: 3, atk: 4 },
    ],
    tags: ["a"],
  };
  const after = {
    stats: [
      { hp: 1, atk: 2 },
      { hp: 5, atk: 4 },
    ],
    tags: ["a", "b"],
  };
  assert.deepEqual(
    diffValues(before, after).map((d) => d.path),
    ["stats", "tags"],
  );
  assert.deepEqual(diffDetailed(before, after), [
    { path: "stats.1.hp", before: 3, after: 5 },
    { path: "tags", before: ["a"], after: ["a", "b"] },
  ]);
});
