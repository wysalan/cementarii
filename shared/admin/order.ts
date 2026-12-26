import { ABILITY_KINDS } from "./schemas";

/** 依多個鍵排序的比較函式 */
export const byOrder =
  <T>(...keys: ((x: T) => number | string)[]) =>
  (a: T, b: T) => {
    for (const k of keys) {
      const x = k(a);
      const y = k(b);
      if (x !== y) return x < y ? -1 : 1;
    }
    return 0;
  };

/** 技能：種類、順序、加強前在前 */
export const abilityOrder = byOrder<{
  kind: (typeof ABILITY_KINDS)[number];
  sortOrder: number;
  isEnhanced: boolean;
}>(
  (a) => ABILITY_KINDS.indexOf(a.kind),
  (a) => a.sortOrder,
  (a) => Number(a.isEnhanced),
);

/** 素材消耗：種類、階段、素材 ID */
export const costOrder = byOrder<{ kind: string; stage: number; materialId: number }>(
  (x) => x.kind,
  (x) => x.stage,
  (x) => x.materialId,
);

export const abilityKey = (a: { kind: string; sortOrder: number; isEnhanced: boolean }) =>
  `${a.kind}:${a.sortOrder}:${a.isEnhanced}`;
