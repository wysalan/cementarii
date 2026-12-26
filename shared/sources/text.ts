/** Yatta 的換行是字面上的 \n；{LINK#N11310001} 只保留 {LINK}；<i> 改成 <em> */
export const yattaText = (s: string | null | undefined) =>
  s
    ? s
        // 時區變數（例如愛可菲「每週一凌晨4點重置。{TIMEZONE}」）在遊戲中會換成伺服器時區，網站上不顯示；
        // 開頭的 # 是標記文字含有變數用的，一起去掉（其他含變數的文字保留 #，由前端 parser 去掉）
        .replace(/^#([^]*)\{TIMEZONE\}/, "$1")
        .replace(/\\n/g, "\n")
        .replace(/LINK#[A-Z]+\d+/g, "LINK")
        // 沒有內容的連結（官方文字的錯誤，例如瓦列里普攻結尾的 {LINK#N11370002}{/LINK}）整個移除
        .replace(/\{LINK\}\s*\{\/LINK\}/g, "")
        .replace(/<(\/?)i>/g, "<$1em>")
    : null;

/** 必填的文字欄位，空白時丟出含欄位名稱的錯誤 */
export const required = (value: unknown, label: string) => {
  if (typeof value !== "string" || !value) throw new Error(`${label} 是空的`);
  return value;
};

/** 空字串一律轉成 NULL */
export const emptyToNull = (s: string | null | undefined) => (s ? s : null);

/** 依對照表轉換代號，遇到不認得的值立刻停下 */
export function mapCode<T extends string>(map: Record<string, T>, code: string, label: string): T {
  const value = map[code];
  if (!value) throw new Error(`未知的${label}：${code}`);
  return value;
}

/** 英文名稱 → slug（Hu Tao → hu-tao；King's Squire → kings-squire），與既有資料的 slug 規則一致 */
export const slugify = (name: string) =>
  name
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/['’"“”]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");

/** 與鍵的順序無關的 JSON（jsonb 會重新排列物件的鍵） */
export function canonicalJson(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(canonicalJson).join(",")}]`;
  if (value && typeof value === "object")
    return `{${Object.keys(value)
      .sort()
      .map((k) => `${JSON.stringify(k)}:${canonicalJson((value as Record<string, unknown>)[k])}`)
      .join(",")}}`;
  return JSON.stringify(value);
}
