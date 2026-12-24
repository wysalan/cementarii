// 角色資料的轉換（只用 Yatta 與 HoYoWiki），腳本與後台共用
import { z } from "zod";
import type { AbilityParameters, CharacterImages } from "../../server/db/schema/types";
import { r2Images } from "./images";
import {
  AbilityParametersSchema,
  CharacterStatsSchema,
  GlossarySchema,
  ImagesSchema,
  nonEmpty,
  VoiceActorsSchema,
} from "./schemas";
import { canonicalJson, emptyToNull, mapCode, required, yattaText } from "./text";
import { BODY_TYPE_MAP, loreOf, WEAPON_TYPE_MAP, yattaRelatedEffects } from "./yatta";

const LOCALE = "zh-TW" as const;

type Element = "pyro" | "hydro" | "anemo" | "electro" | "dendro" | "cryo" | "geo";

/** 空、熒的遊戲 ID */
export const TRAVELER_IDS = { aether: 10000005, lumine: 10000007 } as const;

/** 旅行者：aether-hydro → { variant: "aether", element: "hydro" } */
export function travelerOf(slug: string) {
  const m = /^(aether|lumine)-([a-z]+)$/.exec(slug);
  return m ? { variant: m[1]!, element: m[2] as Element } : null;
}

/**
 * 角色加強（魔導·秘儀）的實裝版本：Yatta 以 buff 標記加強角色，加強後的天賦與命之座說明在 descriptionBuff，
 * 但兩邊都沒有實裝版本，在此手動對照（與 Yatta 的 buff 不一致時會停下）
 */
export const ENHANCED_IN: Record<number, string> = {
  10000020: "6.2", // 雷澤
  10000022: "6.2", // 溫迪
  10000029: "6.2", // 可莉
  10000031: "6.2", // 菲謝爾
  10000038: "6.2", // 阿貝多
  10000041: "6.2", // 莫娜
  10000043: "6.2", // 砂糖
  10000024: "6.7", // 北斗
  10000035: "6.7", // 七七
  10000039: "6.7", // 迪奧娜
  10000058: "6.7", // 八重神子
  10000071: "6.7", // 賽諾
  10000086: "6.7", // 萊歐斯利
  10000109: "6.7", // 夢見月瑞希
};

/**
 * 加強前的內容：資料來源只剩加強後的版本、加強前的內容只存在既有資料庫時，在此保留（鍵為「角色 ID:技能種類:排序」）；
 * 該技能的原本版本改用這裡的內容，加強版改用資料來源的內容（有 descriptionBuff 時用 descriptionBuff）
 */
export const BEFORE_ENHANCEMENT: Record<
  string,
  { description: string; labels?: string[]; parameters?: AbilityParameters }
> = {
  // 夢見月瑞希 戰技 秋沙歌枕巡禮
  "10000109:elemental_skill:0": {
    description:
      "編織出「美夢」的回憶，進入懸浮於地面之上的<color=#FFD780FF>夢浮</color>狀態，並對周圍的敵人造成一次<color=#80FFD7FF>風元素範圍傷害</color>。\n\n<color=#FFD780FF>夢浮</color>\n·處於夢浮狀態下時，夢見月瑞希將持續向前浮行，並將週期性對附近的敵人造成<color=#80FFD7FF>風元素範圍傷害</color>。\n·期間，夢見月瑞希可以控制浮行的方向，並提升元素爆發<color=#FFD780FF>安樂秘湯療法</color>中的<color=#FFD780FF>夢見風名物點心</color>的拾取距離。\n·基於夢見月瑞希的元素精通，提升隊伍中附近的角色觸發的擴散反應造成的傷害。\n·夢見月瑞希退場時，或是再次施放技能時，夢浮狀態將會結束。\n\n<em>「宵宵夕月夢相逢，心曲繾綣繞意中。」</em>",
    labels: [
      "技能傷害|{param4:F1P}",
      "持續攻擊傷害|{param1:F1P}",
      "夢浮持續時間|{param5:F1}秒",
      "每點精通提升擴散傷害百分比|{param2:F2P}",
      "冷卻時間|{param3:F1}秒",
    ],
    parameters: {
      param1: [
        0.44912, 0.482804, 0.516488, 0.5614, 0.595084, 0.628768, 0.67368, 0.718592, 0.763504,
        0.808416, 0.853328, 0.89824, 0.95438, 1.01052, 1.06666,
      ],
      param2: [
        0.0018, 0.0021, 0.0024, 0.0027, 0.003, 0.0033, 0.0036, 0.0039, 0.0042, 0.0045, 0.0048,
        0.0051, 0.0054, 0.0057, 0.006,
      ],
      param3: [15, 15, 15, 15, 15, 15, 15, 15, 15, 15, 15, 15, 15, 15, 15],
      param4: [
        0.57744, 0.620748, 0.664056, 0.7218, 0.765108, 0.808416, 0.86616, 0.923904, 0.981648,
        1.039392, 1.097136, 1.15488, 1.22706, 1.29924, 1.37142,
      ],
      param5: [5, 5, 5, 5, 5, 5, 5, 5, 5, 5, 5, 5, 5, 5, 5],
    },
  },
  // 夢見月瑞希 被動 名月浮聲
  "10000109:passive:1": {
    description:
      "夢見月瑞希在夢浮狀態下觸發擴散反應時，夢浮狀態的持續時間延長2.5秒。該效果每0.3秒至多觸發1次，在一次夢浮狀態期間至多觸發2次。",
  },
  // 夢見月瑞希 命座 宿霧若水遙
  "10000109:constellation:1": {
    description:
      "夢見月瑞希處於夢浮狀態下時，每3.5秒將對附近的敵人施加持續3秒的「二十三夜待」效果。處於二十三夜待狀態下的敵人受到風元素傷害而觸發擴散反應時，將移除該效果，使此次擴散反應對該敵人造成的傷害提升，提升值相當於夢見月瑞希元素精通的1100%。",
  },
  // 夢見月瑞希 命座 慕念縈心間
  "10000109:constellation:6": {
    description:
      "夢見月瑞希處於夢浮狀態下時，隊伍中附近的角色觸發的擴散反應造成的傷害能夠造成暴擊，暴擊率固定為30%，暴擊傷害固定為100%。",
  },
};

/**
 * Yatta 的 labels 已是加強後的版本，加強前後各自依索引挑出（鍵為「角色 ID:技能種類」）；
 * labels 數量與 length 不同時會停下，避免資料來源更新後對錯位置
 */
export const ENHANCED_LABELS: Record<
  string,
  { length: number; before: number[]; after: number[] }
> = {
  // 溫迪普攻：加強後多了「颶風箭傷害」
  "10000022:normal_attack": {
    length: 11,
    before: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9],
    after: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10],
  },
  // 七七戰技：加強後的冷卻時間（param11）取代原本 param7 的位置，再接上協同攻擊傷害與協同攻擊冷卻時間
  "10000035:elemental_skill": {
    length: 9,
    before: [0, 1, 2, 3, 4, 5],
    after: [0, 1, 2, 3, 4, 8, 6, 7],
  },
};

/**
 * 上限突破（90→95、95→100 級）的素材：所有角色（含奇偶）共用，只需要無主的命星；
 * Yatta 的突破資料只到 90 級，在此補上第 7、8 階
 */
export const LEVEL_BREAK_COSTS = [
  { kind: "ascension" as const, stage: 7, materialId: 104300, count: 1 },
  { kind: "ascension" as const, stage: 8, materialId: 104300, count: 2 },
];

/** Yatta 的元素代碼 */
const YATTA_ELEMENT_MAP = {
  Fire: "pyro",
  Water: "hydro",
  Wind: "anemo",
  Electric: "electro",
  Grass: "dendro",
  Ice: "cryo",
  Rock: "geo",
} as const satisfies Record<string, Element>;

/** 所屬代碼 → 地區名稱（與資料庫既有資料一致；不屬於任何地區的留空） */
const REGION_NAMES: Record<string, string> = {
  ASSOC_MONDSTADT: "蒙德",
  ASSOC_LIYUE: "璃月",
  ASSOC_INAZUMA: "稻妻",
  ASSOC_SUMERU: "須彌",
  ASSOC_FONTAINE: "楓丹",
  ASSOC_NATLAN: "納塔",
  ASSOC_NODKRAI: "挪德卡萊",
  ASSOC_NODKRAI_ZIBAI: "璃月",
  ASSOC_SNEZHNAYA: "至冬",
  ASSOC_SNEZHNAYA_STAR: "至冬",
  ASSOC_FATUI: "至冬",
};

/** 旅行者各元素的實裝版本：Yatta 的實裝時間不準，不能用來推算 */
const TRAVELER_RELEASED_IN: Partial<Record<Element, string>> = {
  anemo: "1.0",
  geo: "1.0",
  electro: "2.0",
  dendro: "3.0",
  hydro: "4.0",
  pyro: "5.3",
  cryo: "7.0",
};

/** Yatta 的時間不符合 releasedAtOf 規則的角色，直接指定實裝時間 */
export const RELEASED_AT_OVERRIDES: Record<string, string> = {
  klee: "2020-10-20T18:00:00+08:00", // Yatta 記成開服，實際是 1.0 下半卡池
  sigewinne: "2024-06-25T18:00:00+08:00", // Yatta 比下半卡池晚了一天多
};

export const MORA_ID = 202;

/** 旅行者的名稱（Yatta 兩人都是「旅行者」） */
const TRAVELER_NAMES = { aether: "空", lumine: "熒" } as Record<string, string>;

/**
 * 衣裝與奇偶的描述：去掉開頭標記含有變數的 #；奇偶依體型選 {F#妳}{M#你}（與資料庫既有資料一致），
 * 其他變數（{F#…}{M#…}、{REALNAME…}）保留給前端處理
 */
const plainText = (s: string | null | undefined, gender?: "F" | "M") => {
  let text = yattaText(s)?.replace(/^#/, "") ?? null;
  if (text && gender)
    text = text.replace(/\{F#([^}]*)\}\{M#([^}]*)\}/g, (_, f: string, m: string) =>
      gender === "F" ? f : m,
    );
  return text;
};

/** Yatta 用「——」表示沒有 */
const noDash = (s: string | null | undefined) => (s && s !== "——" ? s : null);

export type VersionDate = { version: string; releasedOn: string | null };

/**
 * 實裝時間落在哪個版本：更新日（UTC+8）往前兩天內已開始的最新版本，Yatta 的實裝時間常比更新日早一天；
 * 沒有填更新日的版本不會被選到
 */
export function inferVersion(versions: VersionDate[], at: Date) {
  let found: { version: string; start: number } | null = null;
  for (const v of versions) {
    if (!v.releasedOn) continue;
    const start = Date.parse(`${v.releasedOn}T00:00:00+08:00`) - 2 * 86400e3;
    if (start <= at.getTime() && (!found || start > found.start))
      found = { version: v.version, start };
  }
  // 每個版本 42 天，既有角色最晚在版本開始後 28 天實裝；超過 35 天表示所屬的版本還沒加進資料表
  if (found && at.getTime() - found.start > (35 + 2) * 86400e3) return null;
  return found?.version ?? null;
}

const HOUR = 3600e3;

/**
 * 把 Yatta 的實裝時間換成實際的時間（UTC+8）
 * - Yatta 把上半實裝的記成更新日前一天的 05:00 或 06:00 → 更新日 06:00
 * - 下半卡池實裝的記成卡池開始後 5～6 小時 → 之前最近的 18:00（下半卡池的開始時間）
 * - at 為 null（旅行者）時一律是更新日 06:00；版本沒有更新日時照原樣回傳
 */
export function releasedAtOf(versions: VersionDate[], version: string | null, at: Date | null) {
  const releasedOn = versions.find((v) => v.version === version)?.releasedOn;
  if (!releasedOn) return at;
  const start = new Date(`${releasedOn}T06:00:00+08:00`);
  if (!at || at.getTime() < start.getTime() + 24 * HOUR) return start;
  // 換成 UTC+8 後往前退 18 小時，取那天的 18:00
  const day = new Date(at.getTime() + (8 - 18) * HOUR).toISOString().slice(0, 10);
  return new Date(`${day}T18:00:00+08:00`);
}

/** 天賦倍率：只留任一等級不為 0 的參數；替代衝刺只有 1 級，重複補滿 15 級 */
function attributesOf(yt: any) {
  let levels = Object.values(yt.promote ?? {}) as { description: string[]; params: number[] }[];
  if (levels.length === 1) levels = Array(15).fill(levels[0]);
  if (levels.length !== 15) throw new Error(`「${yt.name}」的天賦等級有 ${levels.length} 級`);
  const used = levels[0]!.params.flatMap((_, i) =>
    levels.some((l) => l.params[i] !== 0) ? [i] : [],
  );
  return {
    labelsByLevel: z
      .array(z.array(nonEmpty))
      .parse(levels.map((l) => l.description.filter(Boolean))) as string[][],
    parameters: AbilityParametersSchema.parse(
      Object.fromEntries(used.map((i) => [`param${i + 1}`, levels.map((l) => l.params[i]!)])),
    ),
  };
}

export const costItemsOf = (p: { costItems?: Record<string, number>; coinCost?: number }) => [
  ...Object.entries(p.costItems ?? {}).map(([id, count]) => ({ id: Number(id), count })),
  ...(p.coinCost ? [{ id: MORA_ID, count: p.coinCost }] : []),
];

export type YattaCharacterInput = {
  slug: string;
  gameId: number;
  /** avatar/<id>（旅行者是 avatar/<id>-<元素>） */
  avatar: any;
  /** avatarFetter/<id> */
  fetter: any;
  versions: VersionDate[];
  /** 技能名稱 → HoYoWiki 的引言，補 Yatta 沒有的戰技、爆發引言 */
  quotes?: (name: string) => Promise<Map<string, string>>;
};

/** 舊技能的引言已在描述末尾，新技能可能另外提供 descriptionQuote。 */
export function appendTalentQuote(description: string, rawQuote?: string | null) {
  const quote = yattaText(rawQuote)?.trim();
  if (!quote || description.trimEnd().endsWith("</em>")) return description;
  const formatted = quote.startsWith("<em>") ? quote : `<em>${quote}</em>`;
  return `${description.trimEnd()}\n\n${formatted}`;
}

/** 只用 Yatta（與 HoYoWiki 的引言）產生整份角色資料，形狀與資料庫各表相同 */
export async function yattaCharacterOf({
  slug,
  gameId,
  avatar: y,
  fetter,
  versions,
  quotes,
}: YattaCharacterInput) {
  const traveler = travelerOf(slug);
  // 奇偶（manekin、manekina）沒有元素與命之座，不需要突破與天賦素材
  const isManekin = !traveler && !(y.element in YATTA_ELEMENT_MAP);
  const element: Element | null =
    traveler?.element ??
    (isManekin ? null : YATTA_ELEMENT_MAP[y.element as keyof typeof YATTA_ELEMENT_MAP]);

  // Yatta 天賦：type 0 = 普攻、戰技、替代衝刺（依序），1 = 爆發，2 = 被動
  // 名稱空白的是遊戲內部用的佔位資料（雷電將軍的被動、薇斯納的技能），先排除
  const yTalents = (Object.values(y.talent) as any[]).filter((x) => x.name);
  const [normalAttack, skill, sprint] = yTalents.filter((x) => x.type === 0);
  const burst = yTalents.find((x) => x.type === 1);
  // 被動依「突破天賦 → 額外天賦 → 固有天賦」排列，依 skillId 末兩碼判斷：
  // 21、22 為突破天賦；24、51 為額外天賦（魔女的前夜禮、迪奧娜的珍選秘藏、旅行者的異邦的層冰等）；其餘為固有天賦
  const passiveGroup = (p: any) => {
    const suffix = (p.skillId as number) % 100;
    return suffix === 21 || suffix === 22 ? 0 : suffix === 24 || suffix === 51 ? 1 : 2;
  };
  const passives = yTalents
    .filter((x) => x.type === 2)
    .map((p, i) => ({ p, i }))
    .sort((a, b) => passiveGroup(a.p) - passiveGroup(b.p) || a.i - b.i)
    .map(({ p }) => p);

  const enhancedIn = ENHANCED_IN[gameId] ?? null;
  if (!!y.buff !== !!enhancedIn)
    throw new Error(`${slug} 的加強標記與 ENHANCED_IN 不一致（Yatta buff：${!!y.buff}）`);
  /**
   * 有 descriptionBuff（或 BEFORE_ENHANCEMENT 有加強前內容）時，另外產生一筆加強後的技能（kind 與 sortOrder 相同）；
   * 加強時新增的被動（魔女的前夜禮等）在遊戲中不論是否解鎖加強都會顯示，視為一般被動
   */
  const withEnhanced = <
    T extends {
      kind: string;
      sortOrder: number;
      parameters: AbilityParameters | null;
      i18n: { description: string; labels: string[] | null; labelsByLevel: string[][] | null };
    },
  >(
    generated: T,
    src: any,
    enhancedLabels = generated.i18n.labels,
    enhancedLabelsByLevel = generated.i18n.labelsByLevel,
  ) => {
    const before = BEFORE_ENHANCEMENT[`${gameId}:${generated.kind}:${generated.sortOrder}`];
    if (!src.descriptionBuff && !before) return [generated];
    if (!enhancedIn) throw new Error(`${slug} 的「${src.name}」有加強內容，但不在 ENHANCED_IN`);
    const enhanced = {
      ...generated,
      isEnhanced: true,
      i18n: {
        ...generated.i18n,
        description: src.descriptionBuff
          ? required(yattaText(src.descriptionBuff), "descriptionBuff")
          : generated.i18n.description,
        labels: enhancedLabels,
        labelsByLevel: enhancedLabelsByLevel,
      },
    };
    const base = before
      ? {
          ...generated,
          parameters: before.parameters ?? generated.parameters,
          i18n: {
            ...generated.i18n,
            description: before.description,
            labels: before.labels ?? generated.i18n.labels,
            // 手動保留的加強前 labels 沒有各等級的版本
            labelsByLevel: before.labels ? null : generated.i18n.labelsByLevel,
          },
        }
      : generated;
    return [base, enhanced];
  };

  const combat = (
    yt: any,
    kind: "normal_attack" | "elemental_skill" | "elemental_burst" | "alternate_sprint",
  ) => {
    if (!yt) throw new Error(`${slug} 缺少 ${kind}`);
    const { labelsByLevel: levels, parameters } = attributesOf(yt);
    const labels = levels[0]!;
    const split = ENHANCED_LABELS[`${gameId}:${kind}`];
    if (split && (labels.length !== split.length || !yt.descriptionBuff))
      throw new Error(
        `${slug} 的 ${kind} 與 ENHANCED_LABELS 不符（labels 有 ${labels.length} 個）`,
      );
    const pick = (indexes?: number[], from = labels) =>
      indexes ? indexes.map((i) => from[i]!) : from;
    // 1.0 角色等的格式會隨等級改變（F1P → P），這時才存各等級的 labels
    const pickByLevel = (indexes?: number[]) => {
      const byLevel = levels.map((l) => pick(indexes, l));
      return byLevel.some((l) => canonicalJson(l) !== canonicalJson(byLevel[0])) ? byLevel : null;
    };
    const base = {
      kind,
      sortOrder: 0,
      isEnhanced: false,
      icon: nonEmpty.parse(yt.icon),
      parameters,
      i18n: {
        locale: LOCALE,
        name: yt.name as string,
        description: required(yattaText(yt.description), "description"),
        labels: pick(split?.before) as string[] | null,
        labelsByLevel: pickByLevel(split?.before),
      },
    };
    const variants = withEnhanced(base, yt, pick(split?.after), pickByLevel(split?.after));
    for (const { i18n } of variants) {
      i18n.description = appendTalentQuote(i18n.description, yt.descriptionQuote);
    }
    return variants;
  };
  const plain = (kind: "passive" | "constellation") => (a: any, i: number) =>
    withEnhanced(
      {
        kind,
        sortOrder: i + 1,
        isEnhanced: false,
        icon: nonEmpty.parse(a.icon) as string | null,
        parameters: null as AbilityParameters | null,
        i18n: {
          locale: LOCALE,
          name: a.name as string,
          description: required(yattaText(a.description), "description"),
          labels: null as string[] | null,
          labelsByLevel: null as string[][] | null,
        },
      },
      a,
      null,
      null,
    );

  const constellations = Object.values(y.constellation ?? {}) as any[];
  if (constellations.length !== (isManekin ? 0 : 6))
    throw new Error(`${slug} 的命之座有 ${constellations.length} 個`);
  const abilities = [
    ...combat(normalAttack, "normal_attack"),
    ...combat(skill, "elemental_skill"),
    ...combat(burst, "elemental_burst"),
    // 歐洛倫的第三個戰鬥天賦是特殊跳躍，沒有天賦等級，不存
    ...(sprint && Object.keys(sprint.promote ?? {}).length
      ? combat(sprint, "alternate_sprint")
      : []),
    ...passives.flatMap(plain("passive")),
    ...constellations.flatMap(plain("constellation")),
  ];
  // Yatta 仍缺少戰技或爆發引言時，依技能名稱從 HoYoWiki 補上。
  const withoutQuote = abilities.filter(
    (a) =>
      (a.kind === "elemental_skill" || a.kind === "elemental_burst") &&
      !a.i18n.description.includes("<em>"),
  );
  if (withoutQuote.length && quotes && !traveler && !isManekin) {
    const found = await quotes(y.name);
    for (const a of withoutQuote) {
      const quote = found.get(a.i18n.name);
      if (quote) a.i18n.description += `\n\n<em>${quote}</em>`;
    }
  }

  // 剛實裝的角色可能還沒有頭像，依戰技圖示的內部名稱推導（Skill_S_Mitya_01 → UI_AvatarIcon_Mitya）；奇偶男女共用同一張立繪
  const skillName = (skill?.icon as string | undefined)?.match(/^Skill_S_(\w+?)_\d+$/)?.[1];
  const icon: string | undefined = y.icon || (skillName && `UI_AvatarIcon_${skillName}`);
  const rawImages = ImagesSchema.parse({
    icon,
    gacha: isManekin
      ? "UI_Gacha_AvatarImg_Mannequin"
      : icon?.replace("UI_AvatarIcon_", "UI_Gacha_AvatarImg_"),
  });
  const images = r2Images(rawImages);

  const substat: string = required(y.specialProp, "specialProp");
  const prop = (type: string) => (y.upgrade.prop as any[]).find((p) => p.propType === type);
  const base = (type: string) => {
    const p = prop(type);
    if (!p) throw new Error(`${slug} 缺少 ${type}`);
    return p;
  };
  const extraProps = Object.entries((y.upgrade.propOther ?? {}) as Record<string, number>).filter(
    ([type]) => type !== substat,
  );
  const yattaReleasedAt = new Date((y.release as number) * 1000);
  const releasedIn = traveler
    ? (TRAVELER_RELEASED_IN[traveler.element] ?? null)
    : inferVersion(versions, yattaReleasedAt);
  const releasedAt =
    slug in RELEASED_AT_OVERRIDES
      ? new Date(RELEASED_AT_OVERRIDES[slug]!)
      : (releasedAtOf(versions, releasedIn, traveler ? null : yattaReleasedAt) ?? yattaReleasedAt);
  const association = `ASSOC_${required(y.region, "region")}`;
  const row = {
    gameId,
    slug,
    element,
    weaponType: mapCode(WEAPON_TYPE_MAP, y.weaponType, "武器類型"),
    bodyType: mapCode(BODY_TYPE_MAP, `BODY_${y.bodyType}`, "體型"),
    rarity: y.rank as number,
    association,
    birthMonth: (y.birthday?.[0] as number) || null, // 旅行者沒有生日
    birthDay: (y.birthday?.[1] as number) || null,
    stats: CharacterStatsSchema.parse({
      base: {
        hp: base("FIGHT_PROP_BASE_HP").initValue,
        attack: base("FIGHT_PROP_BASE_ATTACK").initValue,
        defense: base("FIGHT_PROP_BASE_DEFENSE").initValue,
        // 突破屬性的初始值：大多數角色是 0；有初始值的在 upgrade.propOther（例如菈烏瑪的元素精通 200）
        ascensionStat: prop(substat)?.initValue ?? y.upgrade.propOther?.[substat] ?? 0,
        // propOther 中突破屬性以外的基礎屬性（例如奈芙爾、米提亞的元素精通 100，突破屬性是暴擊傷害）；沒有時不填
        ...(extraProps.length ? { extra: Object.fromEntries(extraProps) } : {}),
      },
      curves: {
        hp: base("FIGHT_PROP_BASE_HP").type,
        attack: base("FIGHT_PROP_BASE_ATTACK").type,
        defense: base("FIGHT_PROP_BASE_DEFENSE").type,
      },
      ascensionStat: substat,
      promotions: (y.upgrade.promote as any[]).map((p) => ({
        maxLevel: p.unlockMaxLevel,
        hp: p.addProps?.FIGHT_PROP_BASE_HP ?? 0,
        attack: p.addProps?.FIGHT_PROP_BASE_ATTACK ?? 0,
        defense: p.addProps?.FIGHT_PROP_BASE_DEFENSE ?? 0,
        ascensionStat: p.addProps?.[substat] ?? 0,
      })),
    }),
    images,
    releasedIn,
    releasedAt,
    enhancedIn,
  };

  const f = y.fetter ?? {};
  const i18n = {
    locale: LOCALE,
    name: traveler ? TRAVELER_NAMES[traveler.variant]! : (required(y.name, "name") as string),
    title: noDash(f.title),
    description: required(
      isManekin ? plainText(f.detail, y.bodyType === "BOY" ? "M" : "F") : yattaText(f.detail),
      "description",
    ) as string,
    affiliation: noDash(f.native),
    region: REGION_NAMES[association] ?? null,
    constellationName: noDash(f.constellation),
    voiceActors: VoiceActorsSchema.parse({
      en: f.cv?.EN,
      ja: f.cv?.JP,
      ko: f.cv?.KR,
      zhCN: f.cv?.CHS,
    }),
    glossary: GlossarySchema.parse({
      linkToEffect: {},
      linkToTalent: {},
      linkToPassive: {},
      linkToConstellation: {},
      relatedEffects: Object.fromEntries(yattaRelatedEffects(slug, y)),
    }),
  };

  const lore = loreOf(slug, fetter, !!traveler);

  const costs = isManekin
    ? [...LEVEL_BREAK_COSTS]
    : [
        ...(y.upgrade.promote as any[]).slice(1).flatMap((p) =>
          costItemsOf(p).map((m) => ({
            kind: "ascension" as const,
            stage: p.promoteLevel as number,
            materialId: m.id,
            count: m.count,
          })),
        ),
        ...LEVEL_BREAK_COSTS,
        // 天賦素材取戰技的（岩元素旅行者的普攻用蒙德的天賦書，與戰技、爆發不同）；第 2～10 級為 stage 1～9
        ...(Object.values(skill.promote) as any[])
          .filter((p) => p.level >= 2 && p.level <= 10)
          .flatMap((p) =>
            costItemsOf(p).map((m) => ({
              kind: "talent" as const,
              stage: (p.level as number) - 1,
              materialId: m.id,
              count: m.count,
            })),
          ),
      ];

  // 衣裝 ID 依「200000 + 角色編號 × 100 + 順序」推算；預設衣裝沿用角色的圖片。旅行者在 Yatta 沒有衣裝
  const outfitImages: CharacterImages[] = [];
  const outfits = ((y.other?.costume ?? []) as any[]).map((o, i) => {
    const raw = o.isDefault
      ? rawImages
      : ImagesSchema.parse({
          icon: o.icon,
          gacha: (o.icon as string).replace("UI_AvatarIcon_", "UI_Costume_"),
        });
    outfitImages.push(raw);
    return {
      outfitId: 200000 + (gameId - 10000000) * 100 + i,
      variant: traveler?.variant ?? "default",
      isDefault: !!o.isDefault,
      images: r2Images(raw),
      // 衣裝沒有實裝時間，預設衣裝與角色相同，其他的要手動填
      releasedIn: o.isDefault ? row.releasedIn : null,
      name: required(o.name, "name") as string,
      description: emptyToNull(plainText(o.description)),
    };
  });
  if (outfits.length && outfits.filter((o) => o.isDefault).length !== 1)
    throw new Error(`${slug} 的預設衣裝不是剛好一套`);

  return { row, i18n, lore, abilities, costs, outfits, rawImages: [rawImages, ...outfitImages] };
}
