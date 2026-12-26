import assert from "node:assert/strict";
import { test } from "node:test";
import {
  fetchChangelog,
  loggedVersion,
  releaseIds,
  resolveRelease,
  wikiVersion,
  wikiVersions,
} from "../../../shared/sources/releases";

const log = {
  "50": {
    version: "5.0",
    items: {
      material: ["1", 1, "2"],
      avatar: [10000001, "10000005-anemo"],
      reliquary: [100],
      weapon: ["100"],
    },
  },
  "51": { version: "5.1", items: { material: [2] } },
};
test("更新紀錄的網址帶有版本與時間，依分類處理數字、字串以及旅行者 ID", async (t) => {
  const request = t.mock.method(globalThis, "fetch", async (url: string) => {
    const u = new URL(url);
    assert.equal(u.searchParams.get("version"), "5.1");
    assert.ok(u.searchParams.get("t"));
    return Response.json({ data: log });
  });
  const data = await fetchChangelog("5.1");
  assert.deepEqual(releaseIds(data["50"]!, "characters"), ["10000001", "10000005-anemo"]);
  assert.deepEqual(releaseIds(data["50"]!, "materials"), ["1", "2"]);
  assert.equal(await resolveRelease(data, "materials", "1"), "5.0");
  assert.equal(request.mock.callCount(), 1);
  assert.equal(loggedVersion(data, "materials", "100"), undefined);
  assert.equal(loggedVersion(data, "artifacts", "100"), "5.0");
  assert.equal(loggedVersion(data, "weapons", "100"), "5.0");
});
test("同一素材有兩個版本時改查英文 Wiki，無法確認時保留手動選擇", async (t) => {
  let calls = 0;
  t.mock.method(globalThis, "fetch", async (url: string) => {
    calls++;
    if (url.includes("yatta")) return Response.json({ data: { name: "Item" } });
    return Response.json({
      query: {
        pages: {
          1: { title: "Item", categories: [{ title: "Category:Released in Version 5.0" }] },
        },
      },
    });
  });
  assert.equal(await resolveRelease(log, "materials", "2"), "5.0");
  assert.equal(calls, 2);
  assert.equal(wikiVersion(["Category:Released in Version Luna I"]), "6.0");
  assert.equal(wikiVersion(["Category:Released in Version Luna VIII"]), "6.7");
  assert.equal(
    wikiVersion(["Category:Released in Version 1.0", "Category:Released in Version 1.1"]),
    undefined,
  );
  assert.equal(wikiVersion(["Category:Items"]), undefined);
});
test("Wiki 正規化、轉址與下一頁分類", async (t) => {
  t.mock.method(globalThis, "fetch", async (url: string) =>
    Response.json(
      new URL(url).searchParams.has("clcontinue")
        ? {
            query: {
              pages: {
                1: { title: "New", categories: [{ title: "Category:Released in Version 2.6" }] },
              },
            },
          }
        : {
            continue: { clcontinue: "next" },
            query: {
              normalized: [{ from: "old", to: "Old" }],
              redirects: [{ from: "Old", to: "New" }],
              pages: { 1: { title: "New" } },
            },
          },
    ),
  );
  assert.equal((await wikiVersions(["old"])).get("old"), "2.6");
});
