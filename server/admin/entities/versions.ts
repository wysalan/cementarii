import { sql, notExists, and, desc, eq, or, ilike, gte, lte, isNull, isNotNull } from "drizzle-orm";
import * as t from "../../db/schema";
import { versionDraft, type VersionDraft } from "#shared/admin/schemas";
import type { AdminEntity, Reference, Tx } from "../entity";

// 衣裝與任一所屬角色同版登場時，只列出新角色，避免後續新增衣裝影響舊版本。
function visibleOutfit(db: Tx) {
  const links = t.characterOutfits;
  return notExists(
    db
      .select({ id: t.characters.id })
      .from(links)
      .innerJoin(t.characters, eq(t.characters.id, links.characterId))
      .where(
        and(
          eq(links.outfitId, t.outfits.id),
          eq(links.variant, t.outfits.variant),
          eq(t.characters.releasedIn, t.outfits.releasedIn),
        ),
      ),
  );
}

function contentCounts(db: Tx) {
  const version = t.gameVersions.version;
  return {
    characters: db.$count(t.characters, eq(t.characters.releasedIn, version)),
    weapons: db.$count(t.weapons, eq(t.weapons.releasedIn, version)),
    artifacts: db.$count(t.artifactSets, eq(t.artifactSets.releasedIn, version)),
    materials: db.$count(t.materials, eq(t.materials.releasedIn, version)),
    outfits: db.$count(t.outfits, and(eq(t.outfits.releasedIn, version), visibleOutfit(db))),
    enhanced: db.$count(t.characters, eq(t.characters.enhancedIn, version)),
    banners: db.$count(t.wishBanners, eq(t.wishBanners.version, version)),
  };
}

export type VersionListItem = VersionDraft & {
  counts?: Record<keyof ReturnType<typeof contentCounts>, number>;
};

export const versions: AdminEntity<string, VersionDraft, VersionListItem> = {
  name: "versions",
  schema: versionDraft,
  parseId: (raw) => raw,
  idOf: (draft) => draft.version,

  async list(db, { q, dated, from, to, withCounts }) {
    const v = t.gameVersions;
    const items = await db
      .select({
        version: v.version,
        releasedOn: v.releasedOn,
        ...(withCounts ? { counts: contentCounts(db) } : {}),
      })
      .from(t.gameVersions)
      .where(
        and(
          q ? ilike(v.version, `%${q}%`) : undefined,
          dated === "yes"
            ? isNotNull(v.releasedOn)
            : dated === "no"
              ? isNull(v.releasedOn)
              : undefined,
          from ? gte(v.releasedOn, from) : undefined,
          to ? lte(v.releasedOn, to) : undefined,
        ),
      )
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
    const { characters, weapons, artifacts, outfits, banners, materials } =
      await loadVersionContent(tx, id, { includeAllOutfits: true });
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
      ...materials.map((m) => ({
        label: `素材 ${m.name ?? m.id} #${m.id}`,
        to: `/dashboard/materials/${m.id}`,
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

export async function loadVersionContent(tx: Tx, id: string, { includeAllOutfits = false } = {}) {
  const [characters, weapons, artifacts, outfits, banners, materials] = await Promise.all([
    tx
      .select({
        name: t.characterI18n.name,
        slug: t.characters.slug,
        status: t.characters.status,
        rarity: t.characters.rarity,
        icon: sql<string>`${t.characters.images}->>'icon'`,
        releasedIn: t.characters.releasedIn,
        enhancedIn: t.characters.enhancedIn,
      })
      .from(t.characters)
      .leftJoin(
        t.characterI18n,
        and(eq(t.characterI18n.characterId, t.characters.id), eq(t.characterI18n.locale, "zh-TW")),
      )
      .where(or(eq(t.characters.releasedIn, id), eq(t.characters.enhancedIn, id)))
      .orderBy(t.characters.slug),
    tx
      .select({
        slug: t.weapons.slug,
        name: t.weaponI18n.name,
        status: t.weapons.status,
        rarity: t.weapons.rarity,
        icon: sql<string>`${t.weapons.images}->>'icon'`,
      })
      .from(t.weapons)
      .leftJoin(
        t.weaponI18n,
        and(eq(t.weaponI18n.weaponId, t.weapons.id), eq(t.weaponI18n.locale, "zh-TW")),
      )
      .where(eq(t.weapons.releasedIn, id))
      .orderBy(t.weapons.slug),
    tx
      .select({
        slug: t.artifactSets.slug,
        name: t.artifactSetI18n.name,
        status: t.artifactSets.status,
        minRarity: t.artifactSets.minRarity,
        maxRarity: t.artifactSets.maxRarity,
        icon: sql<
          string | null
        >`(select icon from artifact_pieces p where p.set_id = ${t.artifactSets.id} order by p.slot limit 1)`,
      })
      .from(t.artifactSets)
      .leftJoin(
        t.artifactSetI18n,
        and(eq(t.artifactSetI18n.setId, t.artifactSets.id), eq(t.artifactSetI18n.locale, "zh-TW")),
      )
      .where(eq(t.artifactSets.releasedIn, id))
      .orderBy(t.artifactSets.slug),
    tx
      .select({
        id: t.outfits.id,
        variant: t.outfits.variant,
        name: t.outfitI18n.name,
        owner: t.characters.slug,
        icon: sql<string>`${t.outfits.images}->>'icon'`,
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
      .where(and(eq(t.outfits.releasedIn, id), includeAllOutfits ? undefined : visibleOutfit(tx)))
      .orderBy(t.outfits.id, t.outfits.variant, t.characters.slug),
    tx
      .select({
        id: t.wishBanners.id,
        pool: t.wishBanners.pool,
        fiveStarIds: t.wishBanners.fiveStarIds,
        startsAt: t.wishBanners.startsAt,
        endsAt: t.wishBanners.endsAt,
      })
      .from(t.wishBanners)
      .where(eq(t.wishBanners.version, id))
      .orderBy(t.wishBanners.pool, t.wishBanners.startsAt, t.wishBanners.id),
    tx
      .select({
        id: t.materials.id,
        name: t.materialI18n.name,
        rarity: t.materials.rarity,
        icon: t.materials.icon,
      })
      .from(t.materials)
      .leftJoin(
        t.materialI18n,
        and(eq(t.materialI18n.materialId, t.materials.id), eq(t.materialI18n.locale, "zh-TW")),
      )
      .where(eq(t.materials.releasedIn, id))
      .orderBy(t.materials.id),
  ]);
  return { characters, weapons, artifacts, outfits, banners, materials };
}
