import assert from "node:assert/strict";
import { test } from "node:test";
import { createFetchBase } from "../../../app/utils/fetchBase";

const defaults = { slug: "", name: "", title: "" };

test("新增時改選另一個項目，從第一次擷取前的表單開始", () => {
  const base = createFetchBase<typeof defaults>();
  const typed = { ...defaults, title: "手動填寫" };
  assert.deepEqual(base.baseOf("a", typed, defaults), typed);
  base.applied("a");
  const filled = { slug: "a", name: "A", title: "手動填寫" };
  assert.deepEqual(base.baseOf("b", filled, defaults), typed);
  // 沒有填入（擷取失敗）時，同一個項目仍保留目前的內容
  assert.deepEqual(base.baseOf("a", filled, defaults), filled);
});

test("全部還原後重新擷取，不會帶回還原前手動填寫的內容", () => {
  const base = createFetchBase<typeof defaults>();
  base.baseOf("a", { ...defaults, title: "手動填寫" }, defaults);
  base.applied("a");
  assert.deepEqual(base.baseOf("b", { ...defaults }, defaults), defaults);
});

test("編輯既有資料時一律使用目前的內容", () => {
  const base = createFetchBase<typeof defaults>();
  const state = { slug: "a", name: "A", title: "" };
  base.baseOf("a", state);
  base.applied("a");
  const edited = { ...state, title: "修改" };
  assert.deepEqual(base.baseOf("b", edited), edited);
});
