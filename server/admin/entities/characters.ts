import {
  and,
  asc,
  count,
  desc,
  eq,
  ilike,
  isNotNull,
  isNull,
  inArray,
  ne,
  notExists,
  or,
  sql,
  type SQL,
} from "drizzle-orm";
import * as t from "../../db/schema";
import { abilityKey, abilityOrder, costOrder } from "#shared/admin/order";
import { characterDraft, type CharacterDraft } from "#shared/admin/schemas";
import { assertMaterialsExist, bannersOf } from "../costs";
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
  updatedAt: Date;
};

const ZH = "zh-TW" as const;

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

/** 衣裝以 ID 與變體為主鍵，只有同一位角色的各元素（旅行者）可以共用；填到別的角色的衣裝時不能覆寫 */
async function assertOutfitsOwned(tx: Tx, d: CharacterDraft) {
  if (!d.outfits.length) return;
  const taken = await tx
    .select({
      outfitId: t.characterOutfits.outfitId,
      variant: t.characterOutfits.variant,
      slug: t.characters.slug,
    })
    .from(t.characterOutfits)
    .innerJoin(t.characters, eq(t.characters.id, t.characterOutfits.characterId))
    .where(
      and(
        inArray(
          t.characterOutfits.outfitId,
          d.outfits.map((o) => o.outfitId),
        ),
        ne(t.characters.slug, d.slug),
        ne(t.characters.gameId, d.gameId),
      ),
    );
  const issues = d.outfits.flatMap((o, i) => {
    const owner = taken.find((x) => x.outfitId === o.outfitId && x.variant === o.variant);
    return owner
      ? [{ path: `outfits.${i}.outfitId`, message: `這是角色 ${owner.slug} 的衣裝` }]
      : [];
  });
  if (issues.length)
    throw createError({ statusCode: 400, message: "衣裝 ID 已被其他角色使用", data: issues });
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
  const existingIds = new Map(existing.map((a) => [abilityKey(a), a.id]));
  const kept = new Set<number>();
  for (const a of d.abilities) {
    const columns = { icon: a.icon, parameters: a.parameters };
    let abilityId = existingIds.get(abilityKey(a));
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

  async list(
    db,
    { q, category, status, page, pageSize, rarity, weaponType, bodyType, releasedIn, enhanced },
  ) {
    const conditions: SQL[] = [];
    if (rarity) conditions.push(eq(t.characters.rarity, rarity));
    if (weaponType) conditions.push(eq(t.characters.weaponType, weaponType));
    if (bodyType) conditions.push(eq(t.characters.bodyType, bodyType));
    if (enhanced === "yes") conditions.push(isNotNull(t.characters.enhancedIn));
    if (enhanced === "no") conditions.push(isNull(t.characters.enhancedIn));
    if (releasedIn) conditions.push(eq(t.characters.releasedIn, releasedIn));
    if (category === "none") conditions.push(isNull(t.characters.element));
    else if (category)
      conditions.push(eq(t.characters.element, category as CharacterDraft["element"] & string));
    if (status) conditions.push(eq(t.characters.status, status));
    if (q) {
      const byText = or(ilike(t.characterI18n.name, `%${q}%`), ilike(t.characters.slug, `%${q}%`))!;
      conditions.push(
        Number.isSafeInteger(Number(q)) ? or(byText, eq(t.characters.gameId, Number(q)))! : byText,
      );
    }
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
          updatedAt: t.characters.updatedAt,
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
      abilities: c.abilities.sort(abilityOrder).map((a) => ({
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
        .sort(costOrder)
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
    await assertMaterialsExist(tx, draft.costs);
    await assertOutfitsOwned(tx, draft);
    const [row] = await tx
      .insert(t.characters)
      .values({ slug: draft.slug, status: "draft", ...mainColumns(draft) })
      .returning({ id: t.characters.id });
    await writeChildren(tx, row!.id, draft);
  },

  async update(tx, slug, draft) {
    await assertMaterialsExist(tx, draft.costs);
    await assertOutfitsOwned(tx, draft);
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
    refs.push(...(await bannersOf(tx, row.gameId)));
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
