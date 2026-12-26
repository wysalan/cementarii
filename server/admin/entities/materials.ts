import { and, asc, count, eq, ilike, isNull, sql, or, type SQL } from "drizzle-orm";
import * as t from "../../db/schema";
import { materialDraft, type MaterialDraft } from "#shared/admin/schemas";
import type { AdminEntity, Tx } from "../entity";

export type MaterialListItem = {
  id: number;
  name: string | null;
  category: string;
  rarity: number;
  releasedIn: string | null;
  icon: string;
  updatedAt: Date;
};

/** 引用這個素材的角色與武器（slug） */
async function usedBy(db: Tx, id: number) {
  const [characters, weapons] = await Promise.all([
    db
      .selectDistinct({ slug: t.characters.slug })
      .from(t.characterCosts)
      .innerJoin(t.characters, eq(t.characters.id, t.characterCosts.characterId))
      .where(eq(t.characterCosts.materialId, id)),
    db
      .selectDistinct({ slug: t.weapons.slug })
      .from(t.weaponCosts)
      .innerJoin(t.weapons, eq(t.weapons.id, t.weaponCosts.weaponId))
      .where(eq(t.weaponCosts.materialId, id)),
  ]);
  return { characters: characters.map((c) => c.slug), weapons: weapons.map((w) => w.slug) };
}

export const materials: AdminEntity<number, MaterialDraft, MaterialListItem> = {
  name: "materials",
  schema: materialDraft,
  parseId: (raw) => {
    const id = Number(raw);
    return Number.isSafeInteger(id) && id > 0 ? id : undefined;
  },
  idOf: (draft) => draft.id,

  async list(db, { q, category, page, pageSize, rarity, sources, releasedIn }) {
    const conditions: SQL[] = [];
    if (releasedIn) conditions.push(eq(t.materials.releasedIn, releasedIn));
    if (rarity) conditions.push(eq(t.materials.rarity, rarity));
    if (sources === "missing") conditions.push(isNull(t.materialI18n.sources));
    if (sources === "known") conditions.push(sql`cardinality(${t.materialI18n.sources}) > 0`);
    if (sources === "empty") conditions.push(sql`cardinality(${t.materialI18n.sources}) = 0`);
    if (category) conditions.push(eq(t.materials.category, category));
    if (q) {
      const id = Number(q);
      const byName = ilike(t.materialI18n.name, `%${q}%`);
      conditions.push(Number.isSafeInteger(id) ? or(byName, eq(t.materials.id, id))! : byName);
    }
    const where = conditions.length ? and(...conditions) : undefined;
    const zhTW = and(
      eq(t.materialI18n.materialId, t.materials.id),
      eq(t.materialI18n.locale, "zh-TW"),
    );

    const [items, [total]] = await Promise.all([
      db
        .select({
          id: t.materials.id,
          name: t.materialI18n.name,
          category: t.materials.category,
          rarity: t.materials.rarity,
          releasedIn: t.materials.releasedIn,
          icon: t.materials.icon,
          updatedAt: t.materials.updatedAt,
        })
        .from(t.materials)
        .leftJoin(t.materialI18n, zhTW)
        .where(where)
        .orderBy(asc(t.materials.id))
        .limit(pageSize)
        .offset((page - 1) * pageSize),
      db.select({ n: count() }).from(t.materials).leftJoin(t.materialI18n, zhTW).where(where),
    ]);
    return { items, total: total?.n ?? 0 };
  },

  async load(db, id) {
    const m = await db.query.materials.findFirst({
      where: (m, { eq }) => eq(m.id, id),
      with: { i18n: { where: (i, { eq }) => eq(i.locale, "zh-TW") } },
    });
    if (!m) return undefined;
    const text = m.i18n[0];
    return {
      id: m.id,
      category: m.category as MaterialDraft["category"],
      rarity: m.rarity,
      releasedIn: m.releasedIn,
      icon: m.icon,
      sourceRefs: m.sourceRefs,
      i18n: {
        "zh-TW": {
          name: text?.name ?? "",
          typeText: text?.typeText ?? null,
          description: text?.description ?? null,
          sources: text?.sources ?? null,
        },
      },
    };
  },

  async lock(tx, id) {
    const rows = await tx
      .select({ id: t.materials.id })
      .from(t.materials)
      .where(eq(t.materials.id, id))
      .for("update");
    return rows.length > 0;
  },

  async insert(tx, draft) {
    await tx.insert(t.materials).values({
      id: draft.id,
      category: draft.category,
      rarity: draft.rarity,
      releasedIn: draft.releasedIn,
      icon: draft.icon,
      sourceRefs: draft.sourceRefs,
    });
    await tx
      .insert(t.materialI18n)
      .values({ materialId: draft.id, locale: "zh-TW", ...draft.i18n["zh-TW"] });
  },

  async update(tx, id, draft) {
    await tx
      .update(t.materials)
      .set({
        category: draft.category,
        rarity: draft.rarity,
        releasedIn: draft.releasedIn,
        icon: draft.icon,
        sourceRefs: draft.sourceRefs,
      })
      .where(eq(t.materials.id, id));
    const text = draft.i18n["zh-TW"];
    await tx
      .insert(t.materialI18n)
      .values({ materialId: id, locale: "zh-TW", ...text })
      .onConflictDoUpdate({
        target: [t.materialI18n.materialId, t.materialI18n.locale],
        set: text,
      });
  },

  async references(tx, id) {
    const { characters, weapons } = await usedBy(tx, id);
    return [
      ...characters.map((slug) => ({ label: `角色 ${slug} 的素材消耗` })),
      ...weapons.map((slug) => ({ label: `武器 ${slug} 的素材消耗` })),
    ];
  },

  async remove(tx, id) {
    await tx.delete(t.materials).where(eq(t.materials.id, id));
  },

  async cachePaths(db, id) {
    const { characters, weapons } = await usedBy(db, id);
    return [
      "/api/material",
      `/api/material/${id}`,
      ...characters.map((slug) => `/api/character/${slug}`),
      ...weapons.map((slug) => `/api/weapon/${slug}`),
    ];
  },
};
