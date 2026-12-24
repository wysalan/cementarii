import assert from "node:assert/strict";
import { test } from "node:test";
import {
  diffStories,
  diffVoicelines,
  mergeStories,
  mergeVoicelines,
} from "../../../shared/sources/lore";

const story = (title: string, text: string) => ({ title, text });
const line = (title: string, text: string) => ({ type: "friendship" as const, title, text });
const all = (d: { items: { id: string }[] }) => new Set(d.items.map((i) => i.id));

test("故事順序與來源不同時，挑選的更新全部套用並維持目前的順序", () => {
  const diff = diffStories(
    [story("二", "舊二"), story("一", "舊一")],
    [story("一", "新一"), story("二", "新二")],
  );
  assert.deepEqual(mergeStories(diff, all(diff)), [story("二", "新二"), story("一", "新一")]);
  assert.deepEqual(mergeStories(diff, new Set(["1"])), [story("二", "舊二"), story("一", "新一")]);
});

test("手動新增的故事與來源的新故事在同一位置時，兩篇都保留", () => {
  const diff = diffStories(
    [story("一", "內容一"), story("自訂", "手動新增")],
    [story("一", "內容一"), story("二", "內容二")],
  );
  assert.deepEqual(
    diff.items.map((i) => i.label),
    ["新增 二"],
  );
  assert.deepEqual(
    mergeStories(diff, all(diff)).map((s) => s.title),
    ["一", "二", "自訂"],
  );
});

test("來源只改了故事的標題時，更新原本那一篇", () => {
  const diff = diffStories([story("舊標題", "內容")], [story("新標題", "內容")]);
  assert.match(diff.items[0]!.label, /^標題變更 舊標題 → 新標題/);
  assert.deepEqual(mergeStories(diff, all(diff)), [story("新標題", "內容")]);
});

test("語音順序與來源不同時，標題變更仍會套用，既有內容不變", () => {
  const diff = diffVoicelines(
    [line("乙", "乙的內容"), line("甲", "甲的內容")],
    [line("甲", "甲的內容"), line("乙·改", "乙的內容")],
  );
  assert.deepEqual(mergeVoicelines(diff, all(diff)), [
    line("乙·改", "乙的內容"),
    line("甲", "甲的內容"),
  ]);
});

test("順序相同時，新項目依來源的順序插入，目前才有的留在原位", () => {
  const diff = diffVoicelines(
    [line("甲", "1"), line("自訂", "2"), line("丙", "3")],
    [line("甲", "1"), line("乙", "4"), line("丙", "3"), line("丁", "5")],
  );
  const titles = (picked: Set<string>) => mergeVoicelines(diff, picked).map((v) => v.title);
  assert.deepEqual(titles(all(diff)), ["甲", "乙", "自訂", "丙", "丁"]);
  assert.deepEqual(titles(new Set()), ["甲", "自訂", "丙"]);
});
