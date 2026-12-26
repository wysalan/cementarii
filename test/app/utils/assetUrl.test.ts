import assert from "node:assert/strict";
import { test } from "node:test";
import { assetUrl } from "../../../app/utils/assetUrl";

test("assetUrl：更新時間變了，網址就會變", () => {
  const url = "https://assets.cementarii.net/item-icon/UI_ItemIcon_202.webp";
  assert.equal(
    assetUrl("item-icon/UI_ItemIcon_202", "2026-12-26T12:54:58.123Z"),
    `${url}?v=1798289698123`,
  );
  assert.equal(assetUrl("item-icon/UI_ItemIcon_202", 1798289698123), `${url}?v=1798289698123`);
});

test("assetUrl：快取裡的舊資料沒有更新時間時，不加參數", () => {
  assert.equal(
    assetUrl("item-icon/UI_ItemIcon_202"),
    "https://assets.cementarii.net/item-icon/UI_ItemIcon_202.webp",
  );
});
