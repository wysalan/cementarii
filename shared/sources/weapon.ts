import type { RefinementParams, WeaponStats } from "../../server/db/schema/types";
import { costItemsOf } from "./character";
import { emptyToNull, mapCode, required, yattaText } from "./text";
import { WEAPON_TYPE_MAP } from "./yatta";

const PARAM = /<color=#99FFFFFF>(.*?)<\/color>/g;

/**
 * 各階精煉的特效說明（數值已填入）→ 說明模板與各階數值。
 * - 標色的文字中，含數字或各階不同的換成 {0}、{1}…；其他（例如「僅在以下平臺生效：」）保留原文
 * - 固定文字以 R5 為準：R1 常是舊的譯文，和 R2～R5 用字不同
 * - 各階的標色文字數量不同時（例如星鋒劍的 R1 少一段）無法對應，回傳 null
 */
export function refinementOf(texts: string[]) {
  const levels = [...texts];
  // 無法精煉的武器只有 R1，其餘各階沿用前一階
  while (levels.length < 5) levels.push(levels.at(-1)!);
  // split 帶捕捉群組：偶數位置是固定文字，奇數位置是標色的文字
  const parts = levels.map((t) => t.split(PARAM));
  const last = parts.at(-1)!;
  if (parts.some((p) => p.length !== last.length)) return null;
  const params: RefinementParams = [];
  const template = last
    .map((s, i) => {
      if (i % 2 === 0) return s;
      const values = parts.map((p) => p[i]!);
      if (!/\d/.test(s) && values.every((v) => v === s)) return `<color=#99FFFFFF>${s}</color>`;
      params.push(values);
      return `<color=#99FFFFFF>{${params.length - 1}}</color>`;
    })
    .join("");
  return { template, params };
}

/** 依旅行者性別顯示的文字（{F#妳}{M#你}）取男性版本，和既有資料一致 */
export const withoutGender = (s: string | null) =>
  s &&
  s
    .replace(/^#/, "")
    .replace(/\{([FM])#([^}]*)\}/g, (_, g: string, c: string) => (g === "M" ? c : ""));

/** 武器的立繪檔名由圖示檔名推得 */
export const weaponGachaOf = (icon: string) =>
  icon.replace(/^UI_EquipIcon_/, "UI_Gacha_EquipIcon_");

/** Yatta 的故事：去掉開頭的換行與 \r */
export const yattaStory = (s: string | null | undefined) =>
  s ? s.replace(/\r\n/g, "\n").replace(/^\n+/, "").trimEnd() || null : null;

export type YattaWeaponInput = {
  // oxlint-disable-next-line typescript/no-explicit-any
  y: any; // weapon/{id}
  typeCode: string; // 列表中的武器類型代碼（WEAPON_SWORD_ONE_HAND…）
  story: string | null;
};

/** Yatta 的武器 → 後台表單的資料（不含 slug、status、releasedIn、sourceRefs） */
export function yattaWeaponOf({ y, typeCode, story }: YattaWeaponInput) {
  const [attack, substat] = y.upgrade.prop as {
    initValue: number;
    type: string;
    propType: string;
  }[];
  if (!attack) throw new Error("Yatta 沒有武器的攻擊力資料");
  const affix = Object.values(y.affix ?? {})[0] as
    | { name: string; upgrade: Record<string, string> }
    | undefined;
  const texts = affix ? Object.values(affix.upgrade).map((t) => yattaText(t)!) : [];
  const refinement = texts.length ? refinementOf(texts) : { template: "", params: [] };
  const stats: WeaponStats = {
    base: { attack: attack.initValue, ...(substat && { substat: substat.initValue }) },
    curves: { attack: attack.type, ...(substat && { substat: substat.type }) },
    promotions: (
      y.upgrade.promote as { unlockMaxLevel: number; addProps?: Record<string, number> }[]
    ).map((p) => ({ maxLevel: p.unlockMaxLevel, attack: p.addProps?.FIGHT_PROP_BASE_ATTACK ?? 0 })),
  };
  return {
    // 無法自動整理時精煉數值與說明不填（undefined），擷取時就會保留目前的內容
    notes: refinement
      ? []
      : ["各階精煉的特效說明數值數量不同，無法自動整理成模板，精煉數值與特效說明請手動編輯"],
    id: y.id as number,
    weaponType: mapCode(WEAPON_TYPE_MAP, typeCode, "武器類型"),
    rarity: y.rank as number,
    substatType: substat ? substat.propType : null,
    stats,
    refinementParams: refinement?.params,
    images: { icon: required(y.icon, "icon"), gacha: weaponGachaOf(y.icon) },
    i18n: {
      "zh-TW": {
        name: required(y.name, "name"),
        description: required(withoutGender(yattaText(y.description)), "description"),
        effectName: emptyToNull(affix?.name),
        effectDescription: refinement ? emptyToNull(refinement.template) : undefined,
        story,
      },
    },
    costs: (y.upgrade.promote as ({ promoteLevel: number } & Parameters<typeof costItemsOf>[0])[])
      .slice(1)
      .flatMap((p) =>
        costItemsOf(p).map((m) => ({ stage: p.promoteLevel, materialId: m.id, count: m.count })),
      )
      // 和讀取資料庫時的順序一致，比對時才不會只因順序不同就列為差異
      .sort((a, b) => a.stage - b.stage || a.materialId - b.materialId),
  };
}
