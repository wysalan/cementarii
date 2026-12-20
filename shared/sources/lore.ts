import type { Story, Voiceline } from "../../server/db/schema/types";
import { matchItems } from "./suggest";
import { canonicalJson } from "./text";

/**
 * 產生的語音各自對應到資料庫的哪一條：先以標題對應，剩下的再以內容對應（Yatta 會改標題，例如
 * 關於「木偶」… → 關於「木偶」·研究）；對應不到的是新語音
 */
export const matchVoicelines = (current: Voiceline[], generated: Voiceline[]) =>
  matchItems(
    current,
    generated,
    (v) => v.title,
    (v) => v.text,
  );

/**
 * 把產生的語音排成資料庫的順序（以 matchVoicelines 對應），讓兩邊可以逐條比對、補空欄位：
 * 對不到的（資料庫才有的）放資料庫原本的內容；added 是資料庫還沒有的新語音條數
 */
export function alignVoicelines(current: Voiceline[], generated: Voiceline[]) {
  const aligned = [...current];
  let added = 0;
  matchVoicelines(current, generated).forEach((j, i) => {
    if (j === undefined) added++;
    else aligned[j] = generated[i]!;
  });
  return { aligned, added };
}

/**
 * 依產生的順序合併：有挑選的新項目插入、有對應的項目依 replace 決定是否換成產生的內容，
 * 資料庫才有的項目在遇到下一個有對應的項目前輸出（留在原本的相對位置）
 */
export function mergeInOrder<T>(
  current: T[],
  generated: T[],
  match: (number | undefined)[],
  picked: Set<string>,
  replace: (current: T, generated: T) => T,
) {
  const out: T[] = [];
  let next = 0;
  generated.forEach((g, i) => {
    const j = match[i];
    const take = picked.has(String(i + 1));
    if (j === undefined) {
      if (take) out.push(g);
      return;
    }
    while (next < j) out.push(current[next++]!);
    if (next === j) {
      out.push(take ? replace(current[j]!, g) : current[j]!);
      next++;
    }
  });
  while (next < current.length) out.push(current[next++]!);
  return out;
}

export type LoreDiff<T> = {
  current: T[];
  generated: T[];
  match: (number | undefined)[];
  items: { id: string; label: string }[];
};

/**
 * 語音：Yatta 有、資料庫沒有的語音依 Yatta 的順序插入，標題改變的語音更新標題；
 * 既有語音的內容（含手動修改）不覆寫，資料庫才有的語音留在原本的相對位置
 */
export function diffVoicelines(current: Voiceline[], generated: Voiceline[]): LoreDiff<Voiceline> {
  const match = matchVoicelines(current, generated);
  const items = generated.flatMap((g, i) => {
    const j = match[i];
    if (j === undefined) return [{ id: String(i + 1), label: `新增［${g.type}］${g.title}` }];
    if (current[j]!.title !== g.title)
      return [{ id: String(i + 1), label: `標題變更 ${current[j]!.title} → ${g.title}` }];
    return [];
  });
  return { current, generated, match, items };
}
export const mergeVoicelines = (d: LoreDiff<Voiceline>, picked: Set<string>) =>
  mergeInOrder(d.current, d.generated, d.match, picked, (c, g) => ({ ...c, title: g.title }));

/**
 * 故事：Yatta 有、資料庫沒有的故事依 Yatta 的順序插入；內容或標題不同的故事也列出，
 * 挑選時整篇換成 Yatta 的內容（會蓋掉手動修改），沒挑選的維持原樣
 */
export function diffStories(current: Story[], generated: Story[]): LoreDiff<Story> {
  // 先以標題對應；對應不到時，同一位置的故事也沒有對應到別篇，就視為同一篇（標題被改過）
  const used = new Set<number>();
  const match: (number | undefined)[] = generated.map((g) => {
    const j = current.findIndex((c, ci) => !used.has(ci) && c.title === g.title);
    if (j < 0) return undefined;
    used.add(j);
    return j;
  });
  generated.forEach((_, i) => {
    if (match[i] === undefined && i < current.length && !used.has(i)) {
      match[i] = i;
      used.add(i);
    }
  });
  const items = generated.flatMap((g, i) => {
    const j = match[i];
    if (j === undefined) return [{ id: String(i + 1), label: `新增 ${g.title}` }];
    const row = current[j]!;
    if (row.title !== g.title)
      return [
        { id: String(i + 1), label: `標題變更 ${row.title} → ${g.title}（挑選後會整篇覆蓋）` },
      ];
    if (canonicalJson(row) !== canonicalJson(g))
      return [{ id: String(i + 1), label: `內容不同 ${g.title}（挑選後會整篇覆蓋）` }];
    return [];
  });
  return { current, generated, match, items };
}
export const mergeStories = (d: LoreDiff<Story>, picked: Set<string>) =>
  mergeInOrder(d.current, d.generated, d.match, picked, (_, g) => g);
