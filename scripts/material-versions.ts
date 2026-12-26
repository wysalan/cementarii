// 產生可審閱的 SQL，不直接寫入資料庫。執行方式見 docs/version-import.md。
import { db, closeDb } from "./_db";
import { fetchChangelog, loggedVersion, wikiVersions } from "../shared/sources/releases";

try {
  const latest = (
    await db.query.gameVersions.findFirst({
      orderBy: (v, { desc }) => [desc(v.major), desc(v.minor)],
    })
  )?.version;
  const log = await fetchChangelog(latest ?? "latest");
  const { rows } = await db.$client.query<{ id: number; name: string | null }>(
    `select m.id,i.name from materials m left join material_i18n i on i.material_id=m.id and i.locale='en' order by m.id`,
  );
  const releases = new Map<number, string>();
  for (const row of rows) {
    const version = loggedVersion(log, "materials", String(row.id));
    if (version) releases.set(row.id, version);
  }
  const yattaCount = releases.size;
  const missing = rows.filter((r) => !releases.has(r.id));
  const wiki = await wikiVersions(missing.flatMap((r) => (r.name ? [r.name] : [])));
  for (const row of missing) {
    const version = row.name && wiki.get(row.name);
    if (version) releases.set(row.id, version);
    else console.error("請手動確認", row.id, row.name);
  }
  console.error(
    `Yatta ${yattaCount}、Wiki ${releases.size - yattaCount}、未確認 ${rows.length - releases.size}`,
  );
  const groups = new Map<string, number[]>();
  for (const [id, v] of releases) {
    if (!groups.has(v)) groups.set(v, []);
    groups.get(v)!.push(id);
  }
  if (groups.size) {
    console.log(
      "UPDATE materials AS m SET released_in = v.version FROM game_versions AS v WHERE m.released_in IS NULL AND (",
    );
    console.log(
      [...groups]
        .sort()
        .map(
          ([v, ids]) =>
            `  (v.version = '${v}' AND m.id IN (${ids.sort((a, b) => a - b).join(", ")}))`,
        )
        .join(" OR\n"),
    );
    console.log(");");
  }
} finally {
  await closeDb();
}
