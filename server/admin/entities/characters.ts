import {
  and,
  asc,
  count,
  desc,
  eq,
  ilike,
  inArray,
  notExists,
  or,
  sql,
  type SQL,
} from "drizzle-orm";
import * as t from "../../db/schema";
import { ABILITY_KINDS, characterDraft, type CharacterDraft } from "#shared/admin/schemas";
import type { AdminEntity, Tx } from "../entity";

export type CharacterListItem = {
  slug: string;
  name: string | null;
  element: string | null;
  weaponType: string;
  rarity: number;
  status: string;
  icon: string;
  releasedIn: string;
};

const ZH = "zh-TW" as const;

const byOrder =
  <T>(...keys: ((x: T) => number | string)[]) =>
  (a: T, b: T) => {
    for (const k of keys) {
      const x = k(a);
      const y = k(b);
      if (x !== y) return x < y ? -1 : 1;
    }
    return 0;
  };

async function rowOf(db: Tx, slug: string) {
  const [row] = await db
    .select({ id: t.characters.id, gameId: t.characters.gameId, status: t.characters.status })
    .from(t.characters)
    .where(eq(t.characters.slug, slug));
  return row;
}

/** 這個角色用到的素材，以及和它共用衣裝的其他角色（旅行者各元素） */
async function relatedOf(db: Tx, characterId: number) {
  const [materials, sharing] = await Promise.all([
    db
      .selectDistinct({ id: t.characterCosts.materialId })
      .from(t.characterCosts)
      .where(eq(t.characterCosts.characterId, characterId)),
    db.execute(sql`
      select distinct c.slug from character_outfits mine
      join character_outfits other on other.outfit_id = mine.outfit_id and other.variant = mine.variant
      join characters c on c.id = other.character_id
      where mine.character_id = ${characterId} and other.character_id <> ${characterId}`),
  ]);
  return {
    materialIds: materials.map((m) => m.id),
    sharingSlugs: (sharing.rows as { slug: string }[]).map((r) => r.slug),
  };
}

/** 沒有任何角色在用的衣裝一併刪除 */
async function removeOrphanOutfits(tx: Tx) {
  await tx.delete(t.outfits).where(
    notExists(
      tx
        .select({ one: sql`1` })
        .from(t.characterOutfits)
        .where(
          and(
            eq(t.characterOutfits.outfitId, t.outfits.id),
            eq(t.characterOutfits.variant, t.outfits.variant),
          ),
        ),
    ),
  );
}

async function assertMaterialsExist(tx: Tx, draft: CharacterDraft) {
  const ids = [...new Set(draft.costs.map((c) => c.materialId))];
  if (!ids.length) return;
  const found = await tx
    .select({ id: t.materials.id })
    .from(t.materials)
    .where(inArray(t.materials.id, ids));
  const missing = ids.filter((id) => !found.some((m) => m.id === id));
  if (missing.length)
    throw createError({
      statusCode: 400,
      message: `資料庫沒有這些素材：${missing.join("、")}`,
      data: draft.costs.flatMap((c, i) =>
        missing.includes(c.materialId)
          ? [{ path: `costs.${i}.materialId`, message: "沒有這個素材" }]
          : [],
      ),
    });
}

const mainColumns = (d: CharacterDraft) => ({
  gameId: d.gameId,
  element: d.element,
  weaponType: d.weaponType,
  bodyType: d.bodyType,
  rarity: d.rarity,
  association: d.association,
  birthMonth: d.birthMonth,
  birthDay: d.birthDay,
  stats: d.stats,
  images: d.images,
  releasedIn: d.releasedIn,
  releasedAt: d.releasedAt ? new Date(d.releasedAt) : null,
  enhancedIn: d.enhancedIn,
  sourceRefs: d.sourceRefs,
});

/** 主表以外的資料：只動 zh-TW，其他語系保持不動；技能以「種類、順序、是否強化」對應既有的列 */
async function writeChildren(tx: Tx, characterId: number, d: CharacterDraft) {
  const text = d.i18n[ZH];
  await tx
    .insert(t.characterI18n)
    .values({ characterId, locale: ZH, ...text })
    .onConflictDoUpdate({
      target: [t.characterI18n.characterId, t.characterI18n.locale],
      set: text,
    });

  const lore = d.lore[ZH];
  await tx
    .insert(t.characterLore)
    .values({ characterId, locale: ZH, ...lore })
    .onConflictDoUpdate({
      target: [t.characterLore.characterId, t.characterLore.locale],
      set: lore,
    });

  const existing = await tx
    .select({
      id: t.characterAbilities.id,
      kind: t.characterAbilities.kind,
      sortOrder: t.characterAbilities.sortOrder,
      isEnhanced: t.characterAbilities.isEnhanced,
    })
    .from(t.characterAbilities)
    .where(eq(t.characterAbilities.characterId, characterId));
  const keyOf = (a: { kind: string; sortOrder: number; isEnhanced: boolean }) =>
    `${a.kind}:${a.sortOrder}:${a.isEnhanced}`;
  const existingIds = new Map(existing.map((a) => [keyOf(a), a.id]));
  const kept = new Set<number>();
  for (const a of d.abilities) {
    const columns = { icon: a.icon, parameters: a.parameters };
    let abilityId = existingIds.get(keyOf(a));
    if (abilityId) {
      await tx
        .update(t.characterAbilities)
        .set(columns)
        .where(eq(t.characterAbilities.id, abilityId));
    } else {
      const [inserted] = await tx
        .insert(t.characterAbilities)
        .values({
          characterId,
          kind: a.kind,
          sortOrder: a.sortOrder,
          isEnhanced: a.isEnhanced,
          ...columns,
        })
        .returning({ id: t.characterAbilities.id });
      abilityId = inserted!.id;
    }
    kept.add(abilityId);
    const abilityText = a.i18n[ZH];
    await tx
      .insert(t.characterAbilityI18n)
      .values({ abilityId, locale: ZH, ...abilityText })
      .onConflictDoUpdate({
        target: [t.characterAbilityI18n.abilityId, t.characterAbilityI18n.locale],
        set: abilityText,
      });
  }
  const removed = existing.filter((a) => !kept.has(a.id)).map((a) => a.id);
  if (removed.length)
    await tx.delete(t.characterAbilities).where(inArray(t.characterAbilities.id, removed));

  await tx.delete(t.characterCosts).where(eq(t.characterCosts.characterId, characterId));
  if (d.costs.length)
    await tx.insert(t.characterCosts).values(d.costs.map((c) => ({ characterId, ...c })));

  for (const o of d.outfits) {
    const columns = { images: o.images, releasedIn: o.releasedIn };
    await tx
      .insert(t.outfits)
      .values({ id: o.outfitId, variant: o.variant, ...columns })
      .onConflictDoUpdate({ target: [t.outfits.id, t.outfits.variant], set: columns });
    const outfitText = o.i18n[ZH];
    await tx
      .insert(t.outfitI18n)
      .values({ outfitId: o.outfitId, variant: o.variant, locale: ZH, ...outfitText })
      .onConflictDoUpdate({
        target: [t.outfitI18n.outfitId, t.outfitI18n.variant, t.outfitI18n.locale],
        set: outfitText,
      });
  }
  await tx.delete(t.characterOutfits).where(eq(t.characterOutfits.characterId, characterId));
  if (d.outfits.length)
    await tx.insert(t.characterOutfits).values(
      d.outfits.map((o) => ({
        characterId,
        outfitId: o.outfitId,
        variant: o.variant,
        isDefault: o.isDefault,
      })),
    );
  await removeOrphanOutfits(tx);
}

export const characters: AdminEntity<string, CharacterDraft, CharacterListItem> = {
  name: "characters",
  schema: characterDraft,
  parseId: (raw) => (/^[a-z0-9-]+$/.test(raw) ? raw : undefined),
  idOf: (draft) => draft.slug,

  async list(db, { q, category, status, page, pageSize }) {
    const conditions: SQL[] = [];
    if (category)
      conditions.push(eq(t.characters.element, category as CharacterDraft["element"] & string));
    if (status) conditions.push(eq(t.characters.status, status));
    if (q)
      conditions.push(
        or(ilike(t.characterI18n.name, `%${q}%`), ilike(t.characters.slug, `%${q}%`))!,
      );
    const where = conditions.length ? and(...conditions) : undefined;
    const zhTW = and(
      eq(t.characterI18n.characterId, t.characters.id),
      eq(t.characterI18n.locale, ZH),
    );

    const [items, [total]] = await Promise.all([
      db
        .select({
          slug: t.characters.slug,
          name: t.characterI18n.name,
          element: t.characters.element,
          weaponType: t.characters.weaponType,
          rarity: t.characters.rarity,
          status: t.characters.status,
          icon: sql<string>`${t.characters.images}->>'icon'`,
          releasedIn: t.characters.releasedIn,
        })
        .from(t.characters)
        .leftJoin(t.characterI18n, zhTW)
        .where(where)
        .orderBy(
          sql`${t.characters.releasedAt} desc nulls first`,
          desc(t.characters.gameId),
          asc(t.characters.slug),
        )
        .limit(pageSize)
        .offset((page - 1) * pageSize),
      db.select({ n: count() }).from(t.characters).leftJoin(t.characterI18n, zhTW).where(where),
    ]);
    return { items, total: total?.n ?? 0 };
  },

  async load(db, slug) {
    const c = await db.query.characters.findFirst({
      where: (c, { eq }) => eq(c.slug, slug),
      with: {
        i18n: { where: (i, { eq }) => eq(i.locale, ZH) },
        lore: { where: (l, { eq }) => eq(l.locale, ZH) },
        abilities: { with: { i18n: { where: (i, { eq }) => eq(i.locale, ZH) } } },
        costs: true,
      },
    });
    if (!c) return undefined;
    const outfitRows = await db
      .select({
        outfitId: t.characterOutfits.outfitId,
        variant: t.characterOutfits.variant,
        isDefault: t.characterOutfits.isDefault,
        images: t.outfits.images,
        releasedIn: t.outfits.releasedIn,
        name: t.outfitI18n.name,
        description: t.outfitI18n.description,
      })
      .from(t.characterOutfits)
      .innerJoin(
        t.outfits,
        and(
          eq(t.outfits.id, t.characterOutfits.outfitId),
          eq(t.outfits.variant, t.characterOutfits.variant),
        ),
      )
      .leftJoin(
        t.outfitI18n,
        and(
          eq(t.outfitI18n.outfitId, t.outfits.id),
          eq(t.outfitI18n.variant, t.outfits.variant),
          eq(t.outfitI18n.locale, ZH),
        ),
      )
      .where(eq(t.characterOutfits.characterId, c.id))
      .orderBy(asc(t.characterOutfits.outfitId));

    const text = c.i18n[0];
    const lore = c.lore[0];
    return {
      slug: c.slug,
      gameId: c.gameId,
      status: c.status,
      element: c.element,
      weaponType: c.weaponType,
      bodyType: c.bodyType,
      rarity: c.rarity as 4 | 5,
      association: c.association,
      birthMonth: c.birthMonth,
      birthDay: c.birthDay,
      stats: c.stats,
      images: c.images,
      releasedIn: c.releasedIn,
      releasedAt: c.releasedAt?.toISOString() ?? null,
      enhancedIn: c.enhancedIn,
      sourceRefs: c.sourceRefs,
      i18n: {
        [ZH]: {
          name: text?.name ?? "",
          title: text?.title ?? null,
          description: text?.description ?? "",
          affiliation: text?.affiliation ?? null,
          region: text?.region ?? null,
          constellationName: text?.constellationName ?? null,
          voiceActors: text?.voiceActors ?? null,
          glossary: text?.glossary ?? null,
        },
      },
      lore: { [ZH]: { stories: lore?.stories ?? [], voicelines: lore?.voicelines ?? [] } },
      abilities: c.abilities
        .sort(
          byOrder(
            (a) => ABILITY_KINDS.indexOf(a.kind),
            (a) => a.sortOrder,
            (a) => Number(a.isEnhanced),
          ),
        )
        .map((a) => ({
          kind: a.kind,
          sortOrder: a.sortOrder,
          isEnhanced: a.isEnhanced,
          icon: a.icon,
          parameters: a.parameters,
          i18n: {
            [ZH]: {
              name: a.i18n[0]?.name ?? "",
              description: a.i18n[0]?.description ?? "",
              labels: a.i18n[0]?.labels ?? null,
              labelsByLevel: a.i18n[0]?.labelsByLevel ?? null,
            },
          },
        })),
      costs: c.costs
        .sort(
          byOrder(
            (x) => x.kind,
            (x) => x.stage,
            (x) => x.materialId,
          ),
        )
        .map(({ kind, stage, materialId, count }) => ({ kind, stage, materialId, count })),
      outfits: outfitRows.map((o) => ({
        outfitId: o.outfitId,
        variant: o.variant,
        isDefault: o.isDefault,
        images: o.images,
        releasedIn: o.releasedIn,
        i18n: { [ZH]: { name: o.name ?? "", description: o.description ?? null } },
      })),
    };
  },

  async lock(tx, slug) {
    const rows = await tx
      .select({ id: t.characters.id })
      .from(t.characters)
      .where(eq(t.characters.slug, slug))
      .for("update");
    return rows.length > 0;
  },

  async insert(tx, draft) {
    await assertMaterialsExist(tx, draft);
    const [row] = await tx
      .insert(t.characters)
      .values({ slug: draft.slug, status: "draft", ...mainColumns(draft) })
      .returning({ id: t.characters.id });
    await writeChildren(tx, row!.id, draft);
  },

  async update(tx, slug, draft) {
    await assertMaterialsExist(tx, draft);
    const [row] = await tx
      .update(t.characters)
      .set(mainColumns(draft))
      .where(eq(t.characters.slug, slug))
      .returning({ id: t.characters.id });
    await writeChildren(tx, row!.id, draft);
  },

  async setStatus(tx, slug, status) {
    await tx.update(t.characters).set({ status }).where(eq(t.characters.slug, slug));
  },

  async references(tx, slug) {
    const row = await rowOf(tx, slug);
    if (!row) return [];
    const refs = [];
    if (row.status === "published") refs.push({ label: "已發布，要先改回草稿才能刪除" });
    const banners = await tx.execute(sql`
      select pool, starts_at from wish_banners
      where ${row.gameId} = any(five_star_ids) or ${row.gameId} = any(four_star_ids)
      order by starts_at`);
    for (const b of banners.rows as { pool: string; starts_at: string }[])
      refs.push({ label: `祈願卡池 ${b.pool}（${String(b.starts_at).slice(0, 10)}）` });
    return refs;
  },

  async remove(tx, slug) {
    await tx.delete(t.characters).where(eq(t.characters.slug, slug));
    await removeOrphanOutfits(tx);
  },

  async cachePaths(db, slug) {
    const row = await rowOf(db, slug);
    const { materialIds, sharingSlugs } = row
      ? await relatedOf(db, row.id)
      : { materialIds: [], sharingSlugs: [] };
    return [
      "/api/character",
      `/api/character/${slug}`,
      "/api/wish/items",
      ...sharingSlugs.map((s) => `/api/character/${s}`),
      ...materialIds.map((id) => `/api/material/${id}`),
    ];
  },
};
