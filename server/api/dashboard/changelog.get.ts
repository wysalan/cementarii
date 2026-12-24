import { versionDraft } from "#shared/admin/schemas";
import { fetchChangelog } from "#shared/sources/releases";
import { releasePreview } from "../../admin/changelog";
import { latestVersion } from "../../admin/releases";
import { versionDates } from "../../admin/versionDates";

const query = versionDraft.pick({ version: true }).partial();
export default defineEventHandler(async (event) => {
  const { version } = await getValidatedQuery(event, query.parse);
  const db = useAdminDb(event);
  const log = await fetchChangelog(version ?? latestVersion(await versionDates(db))).catch(() => {
    throw createError({ statusCode: 502, message: "無法取得 Yatta 更新紀錄，請稍後重試。" });
  });
  const versions = Object.values(log)
    .map((r) => r.version)
    .sort((a, b) => b.localeCompare(a, "en", { numeric: true }));
  if (!versions.length) throw createError({ statusCode: 502, message: "Yatta 更新紀錄為空" });
  return { versions, ...(await releasePreview(db, log, version ?? versions[0]!)) };
});
