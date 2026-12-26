import { emptyToNull, required, yattaText } from "./text";
import { yattaStory } from "./weapon";

export const ARTIFACT_SLOTS = ["flower", "plume", "sands", "goblet", "circlet"] as const;
export type ArtifactSlot = (typeof ARTIFACT_SLOTS)[number];

/** Yatta 的部位代碼 */
const SLOT_MAP: Record<string, ArtifactSlot> = {
  EQUIP_BRACER: "flower",
  EQUIP_NECKLACE: "plume",
  EQUIP_SHOES: "sands",
  EQUIP_RING: "goblet",
  EQUIP_DRESS: "circlet",
};

/** 部位故事的 readable 名稱：圖示 UI_RelicIcon_15031_4 → Relic15031_4 */
export const relicStoryKey = (icon: string) => icon.replace(/^UI_RelicIcon_/, "Relic");

export type YattaArtifactInput = {
  // oxlint-disable-next-line typescript/no-explicit-any
  y: any; // reliquary/{id}
  stories: Map<string, string | null>; // 圖示 → 故事
};

/** Yatta 的聖遺物 → 後台表單的資料（不含 slug、status、releasedIn、sourceRefs） */
export function yattaArtifactOf({ y, stories }: YattaArtifactInput) {
  const pieces = Object.entries(
    y.suit as Record<string, { name: string; description: string; icon: string }>,
  )
    .map(([code, p]) => ({ slot: SLOT_MAP[code], p }))
    .filter((x): x is { slot: ArtifactSlot; p: (typeof x)["p"] } => !!x.slot)
    .sort((a, b) => ARTIFACT_SLOTS.indexOf(a.slot) - ARTIFACT_SLOTS.indexOf(b.slot));
  if (!pieces.length) throw new Error("Yatta 沒有這組聖遺物的部件");
  const bonuses = Object.values(y.affixList ?? {}).map((t) => yattaText(t as string));
  // 只有一個部件的套裝（祭禮系列）是 1 件套效果，其他依序是 2 件套、4 件套
  const single = pieces.length === 1;
  const levels = y.levelList as number[];
  return {
    id: y.id as number,
    minRarity: Math.min(...levels),
    maxRarity: Math.max(...levels),
    i18n: {
      "zh-TW": {
        name: required(y.name, "name"),
        bonus1pc: single ? emptyToNull(bonuses[0]) : null,
        bonus2pc: single ? null : emptyToNull(bonuses[0]),
        bonus4pc: single ? null : emptyToNull(bonuses[1]),
      },
    },
    pieces: pieces.map(({ slot, p }) => ({
      slot,
      icon: required(p.icon, "icon"),
      i18n: {
        "zh-TW": {
          name: required(p.name, "name"),
          description: emptyToNull(yattaText(p.description)),
          story: stories.get(p.icon) ?? null,
        },
      },
    })),
  };
}

export const yattaArtifactStories = async (
  // oxlint-disable-next-line typescript/no-explicit-any
  y: any,
  fetchYatta: (endpoint: string) => Promise<string>,
) =>
  new Map(
    await Promise.all(
      Object.values(y.suit as Record<string, { icon: string }>).map(
        async (p) =>
          [
            p.icon,
            yattaStory(await fetchYatta(`readable/${relicStoryKey(p.icon)}`).catch(() => null)),
          ] as const,
      ),
    ),
  );
