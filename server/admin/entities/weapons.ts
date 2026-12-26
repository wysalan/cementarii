import { and, asc, count, eq, ilike, isNull, or, sql, type SQL } from "drizzle-orm";
import * as t from "../../db/schema";
import { weaponDraft, type WeaponDraft } from "#shared/admin/schemas";
import { assertMaterialsExist, bannersOf } from "../costs";
import type { AdminEntity, Tx } from "../entity";

export type WeaponListItem = {
  slug: string;
  name: string | null;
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
    .select({ id: t.weapons.id, status: t.weapons.status })
    .from(t.weapons)
    .where(eq(t.weapons.slug, slug));
  return row;
}

const mainColumns = (d: WeaponDraft) => ({
  weaponType: d.weaponType,
  rarity: d.rarity,
  substatType: d.substatType,
  stats: d.stats,
  refinementParams: d.refinementParams,
  images: d.images,
  releasedIn: d.releasedIn,
  sourceRefs: d.sourceRefs,
});

/** 只動 zh-TW，其他語系保持不動 */
async function writeChildren(tx: Tx, weaponId: number, d: WeaponDraft) {
  const text = d.i18n[ZH];
  await tx
    .insert(t.weaponI18n)
    .values({ weaponId, locale: ZH, ...text })
    .onConflictDoUpdate({ target: [t.weaponI18n.weaponId, t.weaponI18n.locale], set: text });
  await tx.delete(t.weaponCosts).where(eq(t.weaponCosts.weaponId, weaponId));
  if (d.costs.length)
    await tx.insert(t.weaponCosts).values(d.costs.map((c) => ({ weaponId, ...c })));
}

export const weapons: AdminEntity<string, WeaponDraft, WeaponListItem> = {
  name: "weapons",
  schema: weaponDraft,
  parseId: (raw) => (/^[a-z0-9-]+$/.test(raw) ? raw : undefined),
  idOf: (draft) => draft.slug,

  async list(db, { q, category, status, page, pageSize, rarity, releasedIn, substat }) {
    const conditions: SQL[] = [];
    if (rarity) conditions.push(eq(t.weapons.rarity, rarity));
    if (releasedIn) conditions.push(eq(t.weapons.releasedIn, releasedIn));
    if (substat)
      conditions.push(
        substat === "none" ? isNull(t.weapons.substatType) : eq(t.weapons.substatType, substat),
      );
    if (category) conditions.push(eq(t.weapons.weaponType, category as WeaponDraft["weaponType"]));
    if (status) conditions.push(eq(t.weapons.status, status));
    if (q) {
      const id = Number(q);
      const byText = or(ilike(t.weaponI18n.name, `%${q}%`), ilike(t.weapons.slug, `%${q}%`))!;
      conditions.push(Number.isSafeInteger(id) ? or(byText, eq(t.weapons.id, id))! : byText);
    }
    const where = conditions.length ? and(...conditions) : undefined;
    const zhTW = and(eq(t.weaponI18n.weaponId, t.weapons.id), eq(t.weaponI18n.locale, ZH));

    const [items, [total]] = await Promise.all([
      db
        .select({
          slug: t.weapons.slug,
          name: t.weaponI18n.name,
          weaponType: t.weapons.weaponType,
          rarity: t.weapons.rarity,
          status: t.weapons.status,
          icon: sql<string>`${t.weapons.images}->>'icon'`,
          releasedIn: t.weapons.releasedIn,
          updatedAt: t.weapons.updatedAt,
        })
        .from(t.weapons)
        .leftJoin(t.weaponI18n, zhTW)
        .where(where)
        // 版本由新到舊（版本號依數字比較）
        .orderBy(
          sql`string_to_array(${t.weapons.releasedIn}, '.')::int[] desc`,
          sql`${t.weapons.rarity} desc`,
          asc(t.weapons.id),
        )
        .limit(pageSize)
        .offset((page - 1) * pageSize),
      db.select({ n: count() }).from(t.weapons).leftJoin(t.weaponI18n, zhTW).where(where),
    ]);
    return { items, total: total?.n ?? 0 };
  },

  async load(db, slug) {
    const w = await db.query.weapons.findFirst({
      where: (w, { eq }) => eq(w.slug, slug),
      with: { i18n: { where: (i, { eq }) => eq(i.locale, ZH) }, costs: true },
    });
    if (!w) return undefined;
    const text = w.i18n[0];
    return {
      id: w.id,
      slug: w.slug,
      status: w.status,
      weaponType: w.weaponType,
      rarity: w.rarity,
      substatType: w.substatType,
      stats: w.stats,
      refinementParams: w.refinementParams,
      images: w.images,
      releasedIn: w.releasedIn,
      sourceRefs: w.sourceRefs,
      i18n: {
        [ZH]: {
          name: text?.name ?? "",
          description: text?.description ?? "",
          effectName: text?.effectName ?? null,
          effectDescription: text?.effectDescription ?? null,
          story: text?.story ?? null,
        },
      },
      costs: w.costs
        .map(({ stage, materialId, count }) => ({ stage, materialId, count }))
        .sort((a, b) => a.stage - b.stage || a.materialId - b.materialId),
    };
  },

  async lock(tx, slug) {
    const rows = await tx
      .select({ id: t.weapons.id })
      .from(t.weapons)
      .where(eq(t.weapons.slug, slug))
      .for("update");
    return rows.length > 0;
  },

  async insert(tx, draft) {
    await assertMaterialsExist(tx, draft.costs);
    await tx
      .insert(t.weapons)
      .values({ id: draft.id, slug: draft.slug, status: "draft", ...mainColumns(draft) });
    await writeChildren(tx, draft.id, draft);
  },

  async update(tx, slug, draft) {
    await assertMaterialsExist(tx, draft.costs);
    const [row] = await tx
      .update(t.weapons)
      .set(mainColumns(draft))
      .where(eq(t.weapons.slug, slug))
      .returning({ id: t.weapons.id });
    await writeChildren(tx, row!.id, draft);
  },

  async setStatus(tx, slug, status) {
    await tx.update(t.weapons).set({ status }).where(eq(t.weapons.slug, slug));
  },

  async references(tx, slug) {
    const row = await rowOf(tx, slug);
    if (!row) return [];
    const refs = [];
    if (row.status === "published") refs.push({ label: "已發布，要先改回草稿才能刪除" });
    refs.push(...(await bannersOf(tx, row.id)));
    return refs;
  },

  async remove(tx, slug) {
    await tx.delete(t.weapons).where(eq(t.weapons.slug, slug));
  },

  async cachePaths(db, slug) {
    const row = await rowOf(db, slug);
    const materialIds = row
      ? (
          await db
            .selectDistinct({ id: t.weaponCosts.materialId })
            .from(t.weaponCosts)
            .where(eq(t.weaponCosts.weaponId, row.id))
        ).map((m) => m.id)
      : [];
    return [
      "/api/weapon",
      `/api/weapon/${slug}`,
      "/api/wish/items",
      ...materialIds.map((id) => `/api/material/${id}`),
    ];
  },
};
