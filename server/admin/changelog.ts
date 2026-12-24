import { eq, inArray } from "drizzle-orm";
import * as t from "../db/schema";
import type { Tx } from "./entity";
import { TRAVELER_IDS } from "#shared/sources/character";
import { fetchYatta, yattaMaterialCategory } from "#shared/sources/yatta";
import { endpoints, releaseIds, type Changelog, type ReleaseKind } from "#shared/sources/releases";

export async function existingEntries(db: Tx, kind: ReleaseKind, refs: string[]) {
  const result = new Map<string, string>();
  if (!refs.length) return result;
  const ids = refs.map((r) => Number(r.split("-")[0]));
  if (kind === "characters") {
    const c = t.characters;
    const rows = await db
      .select({ gameId: c.gameId, slug: c.slug, element: c.element })
      .from(c)
      .where(inArray(c.gameId, ids));
    for (const row of rows) {
      const traveler = Object.values(TRAVELER_IDS).some((id) => id === row.gameId);
      const ref = traveler && row.element ? `${row.gameId}-${row.element}` : String(row.gameId);
      result.set(ref, row.slug);
    }
  } else if (kind === "materials") {
    const rows = await db
      .select({ id: t.materials.id })
      .from(t.materials)
      .where(inArray(t.materials.id, ids));
    for (const row of rows) result.set(String(row.id), String(row.id));
  } else {
    const table = kind === "weapons" ? t.weapons : t.artifactSets;
    const rows = await db
      .select({ id: table.id, slug: table.slug })
      .from(table)
      .where(inArray(table.id, ids));
    for (const row of rows) result.set(String(row.id), row.slug);
  }
  return result;
}

export function findRelease(log: Changelog, version: string) {
  const entry = Object.values(log).find((x) => x.version === version);
  if (!entry) throw createError({ statusCode: 404, message: `Yatta 尚無 ${version} 的更新紀錄` });
  return entry;
}

/** 不收錄的武器：武器外觀（例如「星鋒劍·源光」）、「一心傳」任務中途的半成品（11419～11421） */
export const isSkippedWeapon = (ref: string, item?: { isWeaponSkin?: boolean }) =>
  !!item?.isWeaponSkin || [11419, 11420, 11421].includes(Number(ref));

export async function releasePreview(db: Tx, log: Changelog, version: string) {
  const entry = findRelease(log, version);
  const [saved] = await db
    .select({ releasedOn: t.gameVersions.releasedOn })
    .from(t.gameVersions)
    .where(eq(t.gameVersions.version, version));
  const groups = await Promise.all(
    (Object.keys(endpoints) as ReleaseKind[]).map(async (kind) => {
      const refs = releaseIds(entry, kind);
      const existing = await existingEntries(db, kind, refs);
      type Item = { id: string | number; name: string; type?: string; isWeaponSkin?: boolean };
      const list = refs.length ? await fetchYatta(endpoints[kind]).catch(() => null) : null;
      // 其他種類只是少了名稱；武器少了清單就分不出外觀
      if (kind === "weapons" && refs.length && !list)
        throw createError({ statusCode: 502, message: "無法取得 Yatta 武器清單，請稍後重試。" });
      const names = new Map(
        Object.values((list?.items ?? {}) as Record<string, Item>).map((row) => [
          String(row.id),
          row,
        ]),
      );
      return refs.map((ref) => {
        const item = names.get(ref);
        const typeText =
          kind === "materials" && item?.type
            ? (list?.types?.[item.type] as string | undefined)
            : undefined;
        const skip = kind === "weapons" && isSkippedWeapon(ref, item);
        return {
          kind,
          ref,
          name: item?.name || `#${ref}`,
          existing: existing.get(ref) ?? null,
          skip,
          manualCategory: typeText && !yattaMaterialCategory(typeText) ? typeText : null,
        };
      });
    }),
  );
  const ignored = Object.entries(entry.items)
    .filter(
      ([key, items]) =>
        !Object.values(endpoints).some((e) => e === key) && Array.isArray(items) && items.length,
    )
    .map(([key]) => key);
  return {
    version,
    exists: !!saved,
    releasedOn: saved?.releasedOn ?? null,
    items: groups.flat(),
    ignored,
  };
}
