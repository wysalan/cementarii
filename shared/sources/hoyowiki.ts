export const HOYOWIKI_HEADERS = { "x-rpc-language": "zh-tw", Referer: "https://wiki.hoyolab.com/" };

/**
 * HoYoWiki 技能描述結尾的引言：結尾連續、整行包在 <i> 或 <em> 裡的行
 * （舊角色是 <i>…</i><br/>，新角色是 <p><em>…</em></p>），拿掉標籤後以換行連接；
 * 性別用字「妳/你」改成與 Yatta 相同的 {F#妳}{M#你}。已用 191 個既有引言驗證
 */
export function hoyowikiQuote(desc: string) {
  const lines = desc
    .replace(/<br\s*\/?>|<\/p>/g, "\n")
    .replace(/<p>/g, "")
    .replace(/&nbsp;/g, " ")
    .split("\n")
    .map((l) => l.trim());
  while (lines.length && !lines.at(-1)) lines.pop();
  const quote: string[] = [];
  while (lines.length && /^<(i|em)>[\s\S]*<\/\1>$/.test(lines.at(-1)!))
    quote.unshift(lines.pop()!.replace(/<[^>]*>/g, ""));
  return quote.length ? quote.join("\n").replace(/妳\/你/g, "{F#妳}{M#你}") : null;
}

const HOYOWIKI_API = "https://sg-act-public-api.hoyolab.com/hoyowiki/genshin/wapi";
const HOYOWIKI_STATIC_API = "https://sg-act-public-api-static.hoyolab.com/hoyowiki/genshin/wapi";

/** HoYoWiki 的分類（get_entry_page_list 的 menu_id） */
export const HOYOWIKI_MENU = { characters: "2" } as const;
export const HOYOWIKI_PAGE_SIZE = 30;

export type HoyowikiRequest = { url: string; init: RequestInit };

/** 分類清單的一頁 */
export const hoyowikiListRequest = (menuId: string, page: number): HoyowikiRequest => ({
  url: `${HOYOWIKI_API}/get_entry_page_list`,
  init: {
    method: "POST",
    headers: { ...HOYOWIKI_HEADERS, "Content-Type": "application/json" },
    body: JSON.stringify({
      filters: [],
      menu_id: menuId,
      page_num: page,
      page_size: HOYOWIKI_PAGE_SIZE,
      use_es: true,
    }),
  },
});

/** 單一條目 */
export const hoyowikiEntryRequest = (entryPageId: string): HoyowikiRequest => ({
  url: `${HOYOWIKI_STATIC_API}/entry_page?entry_page_id=${entryPageId}`,
  init: { headers: HOYOWIKI_HEADERS },
});

/** 送出請求並取出 data；HTTP 錯誤或 retcode 不是 0 時丟出錯誤。腳本另外包一層本機快取 */
export async function fetchHoyowiki({ url, init }: HoyowikiRequest): Promise<any> {
  const res = await fetch(url, { ...init, signal: AbortSignal.timeout(15000) });
  if (!res.ok) throw new Error(`HoYoWiki ${url}：HTTP ${res.status}`);
  const json = (await res.json()) as { retcode: number; message: string; data: unknown };
  if (json.retcode !== 0) throw new Error(`HoYoWiki ${url}：${json.message}`);
  return json.data;
}

/** 條目中各天賦的引言（技能名稱 → 引言） */
export function hoyowikiTalentQuotes(entry: any) {
  const quotes = new Map<string, string>();
  for (const m of entry.page.modules)
    for (const c of m.components)
      if (c.component_id === "talent")
        for (const t of JSON.parse(c.data).list) {
          const q = hoyowikiQuote(t.desc);
          if (q) quotes.set(t.title, q);
        }
  return quotes;
}
