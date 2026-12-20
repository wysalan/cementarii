import { StorySchema, VoicelineSchema } from "./schemas";
import { emptyToNull, required, yattaText } from "./text";

/** Yatta API 的 data；腳本另外包一層本機快取 */
export async function fetchYatta(endpoint: string, lang = "cht"): Promise<any> {
  const res = await fetch(`https://gi.yatta.moe/api/v2/${lang}/${endpoint}`);
  if (!res.ok)
    throw new Error(
      `Yatta ${lang === "cht" ? endpoint : `${lang}/${endpoint}`}：HTTP ${res.status}`,
    );
  return ((await res.json()) as { data: any }).data;
}

const LOCALE = "zh-TW" as const;

export const ELEMENT_MAP = {
  ELEMENT_PYRO: "pyro",
  ELEMENT_HYDRO: "hydro",
  ELEMENT_ANEMO: "anemo",
  ELEMENT_ELECTRO: "electro",
  ELEMENT_DENDRO: "dendro",
  ELEMENT_CRYO: "cryo",
  ELEMENT_GEO: "geo",
} as const;

export const WEAPON_TYPE_MAP = {
  WEAPON_SWORD_ONE_HAND: "sword",
  WEAPON_CLAYMORE: "claymore",
  WEAPON_POLE: "polearm",
  WEAPON_BOW: "bow",
  WEAPON_CATALYST: "catalyst",
} as const;

export const BODY_TYPE_MAP = {
  BODY_BOY: "boy",
  BODY_GIRL: "girl",
  BODY_LADY: "lady",
  BODY_MALE: "male",
  BODY_LOLI: "loli",
} as const;

export const BATTLE_START = "元素戰技·其一";

/**
 * 語音解鎖條件裡值為 null 的欄位（例如 questTitle）直接拿掉；
 * 缺少翻譯時 Yatta 會把標題回傳成文本雜湊（數字，例如 2971500783），同樣拿掉
 */
export const tasksWithoutNull = (task: { type: string; questList: Record<string, unknown>[] }) => ({
  type: task.type,
  questList: task.questList.map((q) =>
    Object.fromEntries(
      Object.entries(q).filter(
        ([k, v]) => v != null && !(k.endsWith("Title") && typeof v !== "string"),
      ),
    ),
  ),
});

/** 故事與語音（Yatta avatarFetter）；旅行者的各元素共用同一份 */
export function loreOf(slug: string, fetter: any, isTraveler: boolean) {
  // 「元素戰技·其一」之前是友好度語音；之後是戰鬥語音，但旅行者排在後面的地區話題（關於…）算友好度
  const quotes = Object.values(fetter.quotes) as any[];
  const battleStart = quotes.findIndex((q) => q.title === BATTLE_START);
  // 奇偶沒有故事與語音
  if (quotes.length && battleStart < 0) throw new Error(`${slug} 找不到「${BATTLE_START}」`);
  return {
    locale: LOCALE,
    stories: (Object.values(fetter.story) as any[]).map((s) =>
      StorySchema.parse({
        title: s.title,
        text: yattaText(s.text) ?? "",
        ...(s.title2 ? { title2: s.title2 } : {}),
        ...(s.text2 ? { text2: yattaText(s.text2) } : {}),
        ...(s.tips ? { tips: yattaText(s.tips) } : {}),
      }),
    ),
    voicelines: quotes.map((q, i) =>
      VoicelineSchema.parse({
        type:
          i < battleStart || (isTraveler && q.title.startsWith("關於")) ? "friendship" : "battle",
        title: q.title,
        text: yattaText(q.text),
        ...(q.tips ? { tips: q.tips } : {}),
        ...(q.tasks?.length ? { tasks: q.tasks.map(tasksWithoutNull) } : {}),
      }),
    ),
  };
}

/**
 * 從 Yatta 天賦的 promote（各等級的說明與參數）產生 genshin-db 格式的 labels 與 parameters，
 * 只用於 genshin-db 沒有天賦的角色（奇偶）；已用 72 位角色的 216 個天賦驗證與 genshin-db 完全一致
 */
export function yattaAttributes(yt: any) {
  const levels = Object.values(yt.promote ?? {}) as { description: string[]; params: number[] }[];
  if (levels.length !== 15) throw new Error(`「${yt.name}」的天賦等級有 ${levels.length} 級`);
  // genshin-db 只保留任一等級不為 0 的參數
  const used = levels[0]!.params.flatMap((_, i) =>
    levels.some((l) => l.params[i] !== 0) ? [i] : [],
  );
  return {
    labels: levels[0]!.description.filter(Boolean),
    parameters: Object.fromEntries(
      used.map((i) => [`param${i + 1}`, levels.map((l) => l.params[i]!)]),
    ),
  };
}

/** 遊戲介面才用得到的來源項目：跳轉按鈕、合成數量的格式字串、空字串 */
export const GAME_ONLY_SOURCES = new Set([
  "前往採集",
  "可合成數量：{0}",
  "佔位-可合成數量:{0}",
  "",
]);

/** 拿掉遊戲介面專用的項目；原本有內容、拿掉後全空的視為沒有資料（NULL），不當成「沒有一般取得方式」 */
export function cleanSources(sources: string[] | null) {
  if (!sources?.length) return sources;
  const kept = sources.filter((s) => !GAME_ONLY_SOURCES.has(s) && !s.startsWith("佔位"));
  return kept.length ? kept : null;
}

/** Yatta 素材的 type → genshin-db 的 category；其他類型遇到時再確認對應 */
export const yattaMaterialCategory = (type: string) =>
  type.endsWith("區域特產")
    ? "EXCHANGE"
    : type === "角色培養素材" || type === "角色與武器培養素材"
      ? "AVATAR_MATERIAL"
      : undefined;

/** 名詞說明（名稱 → 說明）：{PARAM#P1312101|3S1} 依 params 代入數值；結尾的 :I 表示以整數顯示（{PARAM#P1402201|3S1:I}） */
export function yattaRelatedEffects(slug: string, y: any): [string, string][] {
  return (Object.values(y.dictionary?.effectsInfo ?? {}) as any[]).map((e) => [
    e.name as string,
    yattaText(
      (e.description as string).replace(/\{PARAM#([^}]+)\}/g, (_, full: string) => {
        const [ref, display] = full.split(":") as [string, string | undefined];
        if (display !== undefined && display !== "I")
          throw new Error(`${slug} 的名詞「${e.name}」的參數 ${full} 有未知的顯示格式`);
        const p = (e.params as any[]).find((x) => x.skillFull === ref);
        if (!p) throw new Error(`${slug} 的名詞「${e.name}」找不到參數 ${full}`);
        const v = p.skillParam.paramValue * p.skillParam.paramMultiplier;
        if (display === "I") return `${Math.round(v)}`;
        return /P/.test(ref.split("|")[1] ?? "") ? `${+(v * 100).toFixed(2)}%` : `${+v.toFixed(2)}`;
      }),
    )!,
  ]);
}

/**
 * Yatta 的素材（/material/:id 的 data），格式與 genshin-db 的相同：已用金蕨、游離者的裂甲驗證說明一致；
 * sources 拿掉 genshin-db 沒有的「塵歌壺種植」。category 對應不到時為 undefined
 */
export function yattaMaterialOf(id: number, y: any) {
  const sources = cleanSources(
    ((y.source ?? []) as { name: string }[]).map((s) => s.name).filter((s) => s !== "塵歌壺種植"),
  );
  return {
    id,
    category: yattaMaterialCategory(y.type),
    rarity: (y.rank as number | undefined) ?? 1,
    icon: required(y.icon, `素材 ${id} 的 icon`),
    name: required(y.name, `素材 ${id} 的 name`),
    typeText: emptyToNull(y.type),
    description: yattaText(y.description),
    sources: sources?.length ? sources : null,
  };
}
