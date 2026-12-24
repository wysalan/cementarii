import { fetchChangelog, resolveRelease, type ReleaseKind } from "#shared/sources/releases";
import type { FetchContext, SourceDraft } from "#shared/sources/adapters";
import type { VersionDate } from "#shared/sources/character";

export function latestVersion(versions: VersionDate[]) {
  return (
    versions.map((v) => v.version).sort((a, b) => b.localeCompare(a, "en", { numeric: true }))[0] ??
    "latest"
  );
}

export async function addRelease(
  draft: SourceDraft,
  kind: ReleaseKind,
  ref: string,
  ctx: FetchContext,
) {
  const versions = await ctx.versions();
  const changes = await fetchChangelog(latestVersion(versions)).catch(() => ({}));
  const version = await resolveRelease(changes, kind, ref).catch(() => undefined);
  if (version && versions.some((v) => v.version === version)) draft.releasedIn = version;
  else {
    draft.$notes ??= [];
    draft.$notes.push(
      version
        ? `查到實裝版本 ${version}，請先新增該遊戲版本，再手動選取。`
        : "無法確認實裝版本，請手動選取。",
    );
  }
  return draft;
}
