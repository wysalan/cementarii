import { count, desc, eq, or } from "drizzle-orm";
import * as t from "../../db/schema";
import { versionDraft, type VersionDraft } from "#shared/admin/schemas";
import type { AdminEntity, Reference } from "../entity";

export type VersionListItem = VersionDraft;

export const versions: AdminEntity<string, VersionDraft, VersionListItem> = {
  name: "versions",
  schema: versionDraft,
  parseId: (raw) => raw,
  idOf: (draft) => draft.version,

  async list(db) {
    const items = await db
      .select({ version: t.gameVersions.version, releasedOn: t.gameVersions.releasedOn })
      .from(t.gameVersions)
      .orderBy(desc(t.gameVersions.major), desc(t.gameVersions.minor));
    return { items, total: items.length };
  },

  async load(db, id) {
    const [row] = await db
      .select({ version: t.gameVersions.version, releasedOn: t.gameVersions.releasedOn })
      .from(t.gameVersions)
      .where(eq(t.gameVersions.version, id));
    return row;
  },

  async lock(tx, id) {
    const rows = await tx
      .select({ version: t.gameVersions.version })
      .from(t.gameVersions)
      .where(eq(t.gameVersions.version, id))
      .for("update");
    return rows.length > 0;
  },

  async insert(tx, draft) {
    const [major, minor] = draft.version.split(".").map(Number) as [number, number];
    await tx
      .insert(t.gameVersions)
      .values({ version: draft.version, major, minor, releasedOn: draft.releasedOn });
  },

  async update(tx, id, draft) {
    await tx
      .update(t.gameVersions)
      .set({ releasedOn: draft.releasedOn })
      .where(eq(t.gameVersions.version, id));
  },

  async references(tx, id) {
    const checks = [
      ["角色", t.characters, or(eq(t.characters.releasedIn, id), eq(t.characters.enhancedIn, id))],
      ["武器", t.weapons, eq(t.weapons.releasedIn, id)],
      ["聖遺物", t.artifactSets, eq(t.artifactSets.releasedIn, id)],
      ["衣裝", t.outfits, eq(t.outfits.releasedIn, id)],
      ["祈願卡池", t.wishBanners, eq(t.wishBanners.version, id)],
    ] as const;
    const refs: Reference[] = [];
    for (const [label, table, where] of checks) {
      const [row] = await tx.select({ n: count() }).from(table).where(where);
      if (row && row.n > 0) refs.push({ label: `${row.n} 筆${label}` });
    }
    return refs;
  },

  async remove(tx, id) {
    await tx.delete(t.gameVersions).where(eq(t.gameVersions.version, id));
  },

  // 前台 API 沒有直接回傳版本的日期
  cachePaths: async () => [],
};
