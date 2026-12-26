import { z } from "zod";
import { fetchYatta } from "./yatta";

export const endpoints = {
  materials: "material",
  characters: "avatar",
  weapons: "weapon",
  artifacts: "reliquary",
} as const;
export type ReleaseKind = keyof typeof endpoints;
const logSchema = z.record(
  z.string(),
  z.object({
    version: z.string().regex(/^\d+\.\d+$/),
    items: z.record(z.string(), z.unknown()),
  }),
);
export type Changelog = z.infer<typeof logSchema>;

// 版本參數區分快取，時間參數讓尚未建檔的新版本也能立即取得最新清單。
export async function fetchChangelog(version: string): Promise<Changelog> {
  const res = await fetch(
    `https://gi.yatta.moe/api/v2/static/changelog?version=${encodeURIComponent(version)}&t=${Date.now()}`,
    { signal: AbortSignal.timeout(12000) },
  );
  if (!res.ok) throw new Error(`Yatta 更新紀錄：HTTP ${res.status}`);
  const body = (await res.json()) as { data: unknown };
  return logSchema.parse(body.data);
}
export function releaseIds(entry: Changelog[string], kind: ReleaseKind) {
  const raw = entry.items[endpoints[kind]];
  if (!Array.isArray(raw)) return [];
  const pattern = kind === "characters" ? /^\d+(?:-[a-z]+)?$/ : /^\d+$/;
  return [...new Set(raw.map(String).filter((id) => pattern.test(id)))];
}
export function loggedVersion(log: Changelog, kind: ReleaseKind, id: string) {
  const versions = new Set(
    Object.values(log)
      .filter((row) => releaseIds(row, kind).includes(id))
      .map((row) => row.version),
  );
  return versions.size === 1 ? [...versions][0] : undefined;
}

const lunarVersions: Record<string, string> = {
  I: "6.0",
  II: "6.1",
  III: "6.2",
  IV: "6.3",
  V: "6.4",
  VI: "6.5",
  VII: "6.6",
  VIII: "6.7",
};
export function wikiVersion(categories: string[]) {
  const found = new Set<string>();
  for (const category of categories) {
    const match = /^Category:Released in Version (?:(\d+\.\d+)|Luna ([IVX]+))$/.exec(category);
    const version = match?.[1] ?? lunarVersions[match?.[2] ?? ""];
    if (version) found.add(version);
  }
  return found.size === 1 ? [...found][0] : undefined;
}

// MediaWiki 可能將英文名稱正規化或重新導向，依回傳標題建立對照。
export async function wikiVersions(names: string[]) {
  const titles = [...new Set(names.filter((n) => n && !n.includes("|")))];
  const result = new Map<string, string>();
  for (let i = 0; i < titles.length; i += 35) {
    const batch = titles.slice(i, i + 35);
    const aliases = new Map<string, string>(),
      categories = new Map<string, string[]>();
    let cursor: Record<string, string> | undefined;
    do {
      const query = new URLSearchParams({
        action: "query",
        format: "json",
        redirects: "1",
        prop: "categories",
        cllimit: "500",
        titles: batch.join("|"),
        ...cursor,
      });
      const res = await fetch("https://genshin-impact.fandom.com/api.php?" + query, {
        signal: AbortSignal.timeout(10000),
      });
      if (!res.ok) throw new Error(`Wiki：HTTP ${res.status}`);
      type Alias = { from: string; to: string };
      const body = (await res.json()) as {
        continue?: Record<string, string>;
        query?: {
          normalized?: Alias[];
          redirects?: Alias[];
          pages: Record<string, { title: string; categories?: { title: string }[] }>;
        };
      };
      if (!body.query) throw new Error("Wiki 查詢失敗");
      for (const a of [...(body.query.normalized ?? []), ...(body.query.redirects ?? [])])
        aliases.set(a.from, a.to);
      for (const page of Object.values(body.query.pages)) {
        categories.set(page.title, [
          ...(categories.get(page.title) ?? []),
          ...(page.categories ?? []).map((c) => c.title),
        ]);
      }
      cursor = body.continue;
    } while (cursor);
    for (const name of batch) {
      const normalized = aliases.get(name) ?? name;
      const version = wikiVersion(categories.get(aliases.get(normalized) ?? normalized) ?? []);
      if (version) result.set(name, version);
    }
  }
  return result;
}

export async function resolveRelease(log: Changelog, kind: ReleaseKind, id: string) {
  const version = loggedVersion(log, kind, id);
  if (version) return version;
  const en = await fetchYatta(`${endpoints[kind]}/${id}`, "en");
  if (typeof en?.name !== "string") return;
  return (await wikiVersions([en.name])).get(en.name);
}
