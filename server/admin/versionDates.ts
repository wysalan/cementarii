import { sql } from "drizzle-orm";
import type { VersionDate } from "../../shared/sources/character";

/** 各版本的更新日，推算實裝版本用；沒有填的用第一個卡池的開始日期 */
export async function versionDates(db: {
  execute: (q: ReturnType<typeof sql>) => Promise<{ rows: unknown[] }>;
}) {
  const { rows } = await db.execute(sql`
    select v.version, coalesce(v.released_on::text, to_char(min(b.starts_at), 'YYYY-MM-DD')) as "releasedOn"
    from game_versions v left join wish_banners b on b.version = v.version
    group by v.version`);
  return rows as VersionDate[];
}
