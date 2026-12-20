import type { CharacterImages } from "../../server/db/schema/types";

export const R2_URL = "https://assets.cementarii.net";
export const LUNARIS_URL = "https://api.lunaris.moe/data/assets";

/**
 * 圖片檔名中的遊戲內部名稱 → R2 上使用的名稱
 * （UI_AvatarIcon_Qin → UI_AvatarIcon_Jean；UI_Costume_QinCostumeSea → UI_Costume_JeanCostumeSea）
 */
const R2_NAME_KEYS: Record<string, string> = {
  Qin: "Jean",
  Ambor: "Amber",
  Noel: "Noelle",
  Feiyan: "Yanfei",
  Tohma: "Thoma",
  Shougun: "Shogun",
  Heizo: "Heizou",
  Momoka: "Kirara",
  Baizhuer: "Baizhu",
  Alhatham: "Alhaitham",
  Yae: "YaeMiko",
  Linette: "Lynette",
  Liney: "Lyney",
  Liuyun: "Xianyun",
  Olorun: "Ororon",
  SkirkNew: "Skirk",
  MarionetteNew: "Sandrone",
  MannequinBoy: "Manekin",
  MannequinGirl: "Manekina",
  Aether: "PlayerBoy", // 旅行者的立繪
  Lumine: "PlayerGirl",
};

/** 轉成 R2 上的圖片檔名 */
export function r2FileName(name: string) {
  return name
    .replace("UI_AvaratIcon_", "UI_AvatarIcon_") // 舊資料的拼字錯誤
    .replace(
      /^(UI_AvatarIcon_|UI_Gacha_AvatarImg_|UI_Costume_)([A-Z][A-Za-z]*?)(?=Costume|$)/,
      (_, prefix: string, key: string) => prefix + (R2_NAME_KEYS[key] ?? key),
    );
}
export const r2Images = (images: CharacterImages): CharacterImages => ({
  icon: r2FileName(images.icon),
  gacha: r2FileName(images.gacha),
});

// 旅行者的立繪 lunaris 沒有，不需要反向對應
const LUNARIS_NAME_KEYS = Object.fromEntries(
  Object.entries(R2_NAME_KEYS)
    .filter(([key]) => key !== "Aether" && key !== "Lumine")
    .map(([key, name]) => [name, key]),
);
/** R2 上的圖片檔名 → lunaris 上的檔名（遊戲內部名稱） */
export function lunarisFileName(name: string) {
  return name.replace(
    /^(UI_AvatarIcon_|UI_Gacha_AvatarImg_|UI_Costume_)([A-Z][A-Za-z]*?)(?=Costume|$)/,
    (_, prefix: string, key: string) => prefix + (LUNARIS_NAME_KEYS[key] ?? key),
  );
}
export const lunarisImages = (images: CharacterImages): CharacterImages => ({
  icon: lunarisFileName(images.icon),
  gacha: lunarisFileName(images.gacha),
});
