import { and, desc, eq, or } from "drizzle-orm";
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
    const [characters, weapons, artifacts, outfits, banners] = await Promise.all([
      tx
        .select({
          name: t.characterI18n.name,
          slug: t.characters.slug,
          releasedIn: t.characters.releasedIn,
          enhancedIn: t.characters.enhancedIn,
        })
        .from(t.characters)
        .leftJoin(
          t.characterI18n,
          and(
            eq(t.characterI18n.characterId, t.characters.id),
            eq(t.characterI18n.locale, "zh-TW"),
          ),
        )
        .where(or(eq(t.characters.releasedIn, id), eq(t.characters.enhancedIn, id)))
        .orderBy(t.characters.slug),
      tx
        .select({ slug: t.weapons.slug, name: t.weaponI18n.name })
        .from(t.weapons)
        .leftJoin(
          t.weaponI18n,
          and(eq(t.weaponI18n.weaponId, t.weapons.id), eq(t.weaponI18n.locale, "zh-TW")),
        )
        .where(eq(t.weapons.releasedIn, id))
        .orderBy(t.weapons.slug),
      tx
        .select({ slug: t.artifactSets.slug, name: t.artifactSetI18n.name })
        .from(t.artifactSets)
        .leftJoin(
          t.artifactSetI18n,
          and(
            eq(t.artifactSetI18n.setId, t.artifactSets.id),
            eq(t.artifactSetI18n.locale, "zh-TW"),
          ),
        )
        .where(eq(t.artifactSets.releasedIn, id))
        .orderBy(t.artifactSets.slug),
      tx
        .select({
          id: t.outfits.id,
          variant: t.outfits.variant,
          name: t.outfitI18n.name,
          owner: t.characters.slug,
        })
        .from(t.outfits)
        .leftJoin(
          t.outfitI18n,
          and(
            eq(t.outfitI18n.outfitId, t.outfits.id),
            eq(t.outfitI18n.variant, t.outfits.variant),
            eq(t.outfitI18n.locale, "zh-TW"),
          ),
        )
        .leftJoin(
          t.characterOutfits,
          and(
            eq(t.characterOutfits.outfitId, t.outfits.id),
            eq(t.characterOutfits.variant, t.outfits.variant),
          ),
        )
        .leftJoin(t.characters, eq(t.characters.id, t.characterOutfits.characterId))
        .where(eq(t.outfits.releasedIn, id))
        .orderBy(t.outfits.id, t.outfits.variant, t.characters.slug),
      tx
        .select({
          id: t.wishBanners.id,
          pool: t.wishBanners.pool,
          startsAt: t.wishBanners.startsAt,
        })
        .from(t.wishBanners)
        .where(eq(t.wishBanners.version, id))
        .orderBy(t.wishBanners.startsAt, t.wishBanners.id),
    ]);
    const title = ({ name, slug }: { name: string | null; slug: string }) =>
      name ? `${name} · ${slug}` : slug;
    const poolNames = { character: "角色", weapon: "武器", chronicled: "集錄" };
    const refs: Reference[] = [
      ...characters.map((c) => ({
        label: `角色 ${title(c)}（${[c.releasedIn === id && "實裝", c.enhancedIn === id && "加強"].filter(Boolean).join("、")}）`,
        to: `/dashboard/characters/${encodeURIComponent(c.slug)}`,
      })),
      ...weapons.map((w) => ({
        label: `武器 ${title(w)}`,
        to: `/dashboard/weapons/${encodeURIComponent(w.slug)}`,
      })),
      ...artifacts.map((a) => ({
        label: `聖遺物 ${title(a)}`,
        to: `/dashboard/artifacts/${encodeURIComponent(a.slug)}`,
      })),
      ...outfits.map((o) => ({
        label: `衣裝 ${o.name ?? ""} #${o.id}（${o.variant}）${o.owner ?? ""}`,
        to: o.owner ? `/dashboard/characters/${encodeURIComponent(o.owner)}` : undefined,
      })),
      ...banners.map((b) => ({
        label: `祈願卡池 #${b.id} · ${poolNames[b.pool]} · ${b.startsAt.slice(0, 16)}`,
      })),
    ];
    return refs;
  },

  async remove(tx, id) {
    await tx.delete(t.gameVersions).where(eq(t.gameVersions.version, id));
  },

  // 前台 API 沒有直接回傳版本的日期
  cachePaths: async () => [],
};
