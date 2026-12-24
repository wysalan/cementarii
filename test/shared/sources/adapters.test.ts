import assert from "node:assert/strict";
import { test } from "node:test";
import { cachedList } from "../../../shared/sources/adapters";

test("列表抓到後在期限內重複使用，過期後重抓", async (t) => {
  t.mock.timers.enable({ apis: ["Date"] });
  let calls = 0;
  const list = cachedList(async () => ++calls);
  assert.equal(await list(), 1);
  assert.equal(await list(), 1);
  t.mock.timers.tick(10 * 60 * 1000 + 1);
  assert.equal(await list(), 2);
});

test("前一個請求失敗或一直沒有結果時，下一個請求自己重抓", async () => {
  const loads: (() => Promise<string>)[] = [
    () => new Promise(() => {}),
    async () => {
      throw new Error("HTTP 503");
    },
    async () => "列表",
  ];
  const list = cachedList(() => loads.shift()!());
  void list();
  await assert.rejects(list(), /503/);
  assert.equal(await list(), "列表");
});
