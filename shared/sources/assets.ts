import type { CharacterImages } from "../../server/db/schema/types";
import type { ArtifactDraft, CharacterDraft, MaterialDraft, WeaponDraft } from "../admin/schemas";
import { lunarisImages, r2Images } from "./images";

/** 一張圖片：R2 上的路徑與 lunaris 上的路徑（皆不含 .webp）；R2 的檔名可能與遊戲內部名稱不同 */
export type ImageAsset = { target: string; source: string };

export const ASSET_TARGET =
  /^(avatar-icon|avatar-img|skill-icon|item-icon|weapon-icon|relic-icon)\/[A-Za-z0-9_]+$/;
export const ASSET_SOURCE =
  /^(avataricon|gachaimg|costume|skills|items|weaponicon|weapongacha|artifacts)\/[A-Za-z0-9_]+$/;

/** 角色或衣裝的頭像與立繪（raw 是遊戲內部名稱；衣裝立繪是 UI_Costume_*，放在 lunaris 的 costume/） */
export function portraitAssets(raw: CharacterImages): ImageAsset[] {
  const r2 = r2Images(raw);
  return [
    { target: `avatar-icon/${r2.icon}`, source: `avataricon/${raw.icon}` },
    {
      target: `avatar-img/${r2.gacha}`,
      source: `${raw.gacha.startsWith("UI_Costume_") ? "costume" : "gachaimg"}/${raw.gacha}`,
    },
  ];
}
export const skillAsset = (icon: string): ImageAsset => ({
  target: `skill-icon/${icon}`,
  source: `skills/${icon}`,
});
export const itemAsset = (icon: string): ImageAsset => ({
  target: `item-icon/${icon}`,
  source: `items/${icon}`,
});
/** 武器的圖示與立繪在 R2 都放在 weapon-icon/ */
export const weaponAssets = (images: CharacterImages): ImageAsset[] => [
  { target: `weapon-icon/${images.icon}`, source: `weaponicon/${images.icon}` },
  { target: `weapon-icon/${images.gacha}`, source: `weapongacha/${images.gacha}` },
];
export const relicAsset = (icon: string): ImageAsset => ({
  target: `relic-icon/${icon}`,
  source: `artifacts/${icon}`,
});

/** 表單上的頭像或立繪；前台直接用表單上的檔名，所以 R2 路徑不能再轉換 */
export function portraitAssetsOf(images: CharacterImages): ImageAsset[] {
  const [icon, gacha] = portraitAssets(lunarisImages(images));
  return [
    { ...icon!, target: `avatar-icon/${images.icon}` },
    { ...gacha!, target: `avatar-img/${images.gacha}` },
  ];
}

/** 角色表單用到的圖片：頭像、立繪、衣裝、技能圖示（空白的略過、路徑重複的只留一個） */
export function characterAssets(draft: CharacterDraft): ImageAsset[] {
  const assets = [
    ...[draft.images, ...draft.outfits.map((o) => o.images)].flatMap((images) =>
      portraitAssetsOf(images).filter((a) => !a.target.endsWith("/")),
    ),
    ...draft.abilities.flatMap((a) => (a.icon ? [skillAsset(a.icon)] : [])),
  ];
  return [...new Map(assets.map((a) => [a.target, a])).values()];
}

// 後台表單和儲存 API 使用同一份對照，避免改了檔名或移除項目後仍寫入舊圖。
export function draftAssets(
  entity: string,
  data: unknown,
  related: MaterialDraft[] = [],
): ImageAsset[] {
  let images: ImageAsset[] = [];
  switch (entity) {
    case "characters":
      images = characterAssets(data as CharacterDraft);
      break;
    case "weapons":
      images = weaponAssets((data as WeaponDraft).images);
      break;
    case "artifacts":
      images = Object.values((data as ArtifactDraft).pieces).flatMap((p) =>
        p?.icon ? [relicAsset(p.icon)] : [],
      );
      break;
    case "materials":
      images = [itemAsset((data as MaterialDraft).icon)];
      break;
  }
  const all = [...images, ...related.map((m) => itemAsset(m.icon))].filter((a) =>
    ASSET_TARGET.test(a.target),
  );
  return [...new Map(all.map((a) => [a.target, a])).values()];
}
