import assert from "node:assert/strict";
import { test } from "node:test";
import { characterAssets, draftAssets, portraitAssetsOf } from "../../../shared/sources/assets";
import { lunarisFileName, r2FileName } from "../../../shared/sources/images";

test("表單只接受使用中的圖片，含一併新增的素材，排除空值、重複與無效路徑", () => {
  const material = { icon: "UI_ItemIcon_123" };
  const related = [material, material] as Parameters<typeof draftAssets>[2];
  assert.deepEqual(draftAssets("materials", material), [
    { target: "item-icon/UI_ItemIcon_123", source: "items/UI_ItemIcon_123" },
  ]);
  assert.deepEqual(
    draftAssets("weapons", { images: { icon: "Sword", gacha: "" } }, related).map((a) => a.target),
    ["weapon-icon/Sword", "item-icon/UI_ItemIcon_123"],
  );
  assert.deepEqual(
    draftAssets("artifacts", {
      pieces: { flower: { icon: "Flower" }, plume: { icon: "../Sword" } },
    }),
    [{ target: "relic-icon/Flower", source: "artifacts/Flower" }],
  );
  assert.deepEqual(draftAssets("materials", { icon: "" }), []);
});

test("lunarisFileName：R2 的檔名轉回遊戲內部名稱，再轉一次會得到原本的檔名", () => {
  for (const name of [
    "UI_AvatarIcon_Jean",
    "UI_Costume_JeanCostumeSea",
    "UI_AvatarIcon_YaeMiko",
    "UI_Gacha_AvatarImg_Kirara",
    "UI_AvatarIcon_PlayerBoy",
    "UI_AvatarIcon_Danica",
  ])
    assert.equal(r2FileName(lunarisFileName(name)), name);
  assert.equal(lunarisFileName("UI_AvatarIcon_Jean"), "UI_AvatarIcon_Qin");
  assert.equal(lunarisFileName("UI_AvatarIcon_PlayerBoy"), "UI_AvatarIcon_PlayerBoy");
});

test("portraitAssetsOf：衣裝立繪從 lunaris 的 costume/ 擷取", () => {
  assert.deepEqual(
    portraitAssetsOf({ icon: "UI_AvatarIcon_JeanCostumeSea", gacha: "UI_Costume_JeanCostumeSea" }),
    [
      {
        target: "avatar-icon/UI_AvatarIcon_JeanCostumeSea",
        source: "avataricon/UI_AvatarIcon_QinCostumeSea",
      },
      {
        target: "avatar-img/UI_Costume_JeanCostumeSea",
        source: "costume/UI_Costume_QinCostumeSea",
      },
    ],
  );
});

test("portraitAssetsOf：填的是遊戲內部名稱時，R2 路徑仍與前台使用的檔名相同", () => {
  assert.deepEqual(
    portraitAssetsOf({ icon: "UI_AvatarIcon_QinCostumeNew", gacha: "UI_Costume_QinCostumeNew" }),
    [
      {
        target: "avatar-icon/UI_AvatarIcon_QinCostumeNew",
        source: "avataricon/UI_AvatarIcon_QinCostumeNew",
      },
      {
        target: "avatar-img/UI_Costume_QinCostumeNew",
        source: "costume/UI_Costume_QinCostumeNew",
      },
    ],
  );
});

test("characterAssets：略過空白的圖片，重複的只留一個", () => {
  const images = { icon: "UI_AvatarIcon_Danica", gacha: "UI_Gacha_AvatarImg_Danica" };
  const draft = {
    images,
    outfits: [{ images }, { images: { icon: "", gacha: "" } }],
    abilities: [{ icon: "Skill_S_Danica_01" }, { icon: null }],
  } as unknown as Parameters<typeof characterAssets>[0];
  assert.deepEqual(
    characterAssets(draft).map((a) => a.target),
    [
      "avatar-icon/UI_AvatarIcon_Danica",
      "avatar-img/UI_Gacha_AvatarImg_Danica",
      "skill-icon/Skill_S_Danica_01",
    ],
  );
});
