import { and, asc, count, eq, ilike, gte, lte, notInArray, or, sql, type SQL } from "drizzle-orm";
import * as t from "../../db/schema";
import { artifactDraft, type ArtifactDraft } from "#shared/admin/schemas";
import { ARTIFACT_SLOTS, type ArtifactSlot } from "#shared/sources/artifact";
import type { AdminEntity, Tx } from "../entity";

export type ArtifactListItem = {
  slug: string;
  name: string | null;
  minRarity: number;
  maxRarity: number;
  status: string;
  icon: string | null;
  releasedIn: string;
  updatedAt: Date;
};

const ZH = "zh-TW" as const;

const mainColumns = (d: ArtifactDraft) => ({
  minRarity: d.minRarity,
  maxRarity: d.maxRarity,
  releasedIn: d.releasedIn,
  sourceRefs: d.sourceRefs,
});

/** 主表以外的資料：只動 zh-TW；表單沒有的部位刪除 */
async function writeChildren(tx: Tx, setId: number, d: ArtifactDraft) {
  const text = d.i18n[ZH];
  await tx
    .insert(t.artifactSetI18n)
    .values({ setId, locale: ZH, ...text })
    .onConflictDoUpdate({
      target: [t.artifactSetI18n.setId, t.artifactSetI18n.locale],
      set: text,
    });
  const slots = ARTIFACT_SLOTS.filter((s) => d.pieces[s]);
  await tx
    .delete(t.artifactPieces)
    .where(
      slots.length
        ? and(eq(t.artifactPieces.setId, setId), notInArray(t.artifactPieces.slot, slots))
        : eq(t.artifactPieces.setId, setId),
    );
  for (const slot of slots) {
    const p = d.pieces[slot]!;
    await tx
      .insert(t.artifactPieces)
      .values({ setId, slot, icon: p.icon })
      .onConflictDoUpdate({
        target: [t.artifactPieces.setId, t.artifactPieces.slot],
        set: { icon: p.icon },
      });
    const pieceText = p.i18n[ZH];
    await tx
      .insert(t.artifactPieceI18n)
      .values({ setId, slot, locale: ZH, ...pieceText })
      .onConflictDoUpdate({
        target: [t.artifactPieceI18n.setId, t.artifactPieceI18n.slot, t.artifactPieceI18n.locale],
        set: pieceText,
      });
  }
}

export const artifacts: AdminEntity<string, ArtifactDraft, ArtifactListItem> = {
  name: "artifacts",
  schema: artifactDraft,
  parseId: (raw) => (/^[a-z0-9-]+$/.test(raw) ? raw : undefined),
  idOf: (draft) => draft.slug,

  async list(db, { q, status, page, pageSize, rarity, releasedIn }) {
    const conditions: SQL[] = [];
    if (rarity)
      conditions.push(lte(t.artifactSets.minRarity, rarity), gte(t.artifactSets.maxRarity, rarity));
    if (releasedIn) conditions.push(eq(t.artifactSets.releasedIn, releasedIn));
    if (status) conditions.push(eq(t.artifactSets.status, status));
    if (q) {
      const id = Number(q);
      const byText = or(
        ilike(t.artifactSetI18n.name, `%${q}%`),
        ilike(t.artifactSets.slug, `%${q}%`),
      )!;
      conditions.push(Number.isSafeInteger(id) ? or(byText, eq(t.artifactSets.id, id))! : byText);
    }
    const where = conditions.length ? and(...conditions) : undefined;
    const zhTW = and(
      eq(t.artifactSetI18n.setId, t.artifactSets.id),
      eq(t.artifactSetI18n.locale, ZH),
    );

    const [items, [total]] = await Promise.all([
      db
        .select({
          slug: t.artifactSets.slug,
          name: t.artifactSetI18n.name,
          minRarity: t.artifactSets.minRarity,
          maxRarity: t.artifactSets.maxRarity,
          status: t.artifactSets.status,
          // 列表用第一個部位（依部位順序）的圖示
          icon: sql<
            string | null
          >`(select icon from artifact_pieces p where p.set_id = ${t.artifactSets.id} order by p.slot limit 1)`,
          releasedIn: t.artifactSets.releasedIn,
          updatedAt: t.artifactSets.updatedAt,
        })
        .from(t.artifactSets)
        .leftJoin(t.artifactSetI18n, zhTW)
        .where(where)
        .orderBy(
          sql`string_to_array(${t.artifactSets.releasedIn}, '.')::int[] desc`,
          asc(t.artifactSets.id),
        )
        .limit(pageSize)
        .offset((page - 1) * pageSize),
      db.select({ n: count() }).from(t.artifactSets).leftJoin(t.artifactSetI18n, zhTW).where(where),
    ]);
    return { items, total: total?.n ?? 0 };
  },

  async load(db, slug) {
    const a = await db.query.artifactSets.findFirst({
      where: (a, { eq }) => eq(a.slug, slug),
      with: {
        i18n: { where: (i, { eq }) => eq(i.locale, ZH) },
        pieces: { with: { i18n: { where: (i, { eq }) => eq(i.locale, ZH) } } },
      },
    });
    if (!a) return undefined;
    const text = a.i18n[0];
    const pieces: ArtifactDraft["pieces"] = {};
    for (const slot of ARTIFACT_SLOTS) {
      const p = a.pieces.find((x) => x.slot === slot);
      if (!p) continue;
      pieces[slot as ArtifactSlot] = {
        icon: p.icon,
        i18n: {
          [ZH]: {
            name: p.i18n[0]?.name ?? "",
            description: p.i18n[0]?.description ?? null,
            story: p.i18n[0]?.story ?? null,
          },
        },
      };
    }
    return {
      id: a.id,
      slug: a.slug,
      status: a.status,
      minRarity: a.minRarity,
      maxRarity: a.maxRarity,
      releasedIn: a.releasedIn,
      sourceRefs: a.sourceRefs,
      i18n: {
        [ZH]: {
          name: text?.name ?? "",
          bonus1pc: text?.bonus1pc ?? null,
          bonus2pc: text?.bonus2pc ?? null,
          bonus4pc: text?.bonus4pc ?? null,
        },
      },
      pieces,
    };
  },

  async lock(tx, slug) {
    const rows = await tx
      .select({ id: t.artifactSets.id })
      .from(t.artifactSets)
      .where(eq(t.artifactSets.slug, slug))
      .for("update");
    return rows.length > 0;
  },

  async insert(tx, draft) {
    await tx
      .insert(t.artifactSets)
      .values({ id: draft.id, slug: draft.slug, status: "draft", ...mainColumns(draft) });
    await writeChildren(tx, draft.id, draft);
  },

  async update(tx, slug, draft) {
    const [row] = await tx
      .update(t.artifactSets)
      .set(mainColumns(draft))
      .where(eq(t.artifactSets.slug, slug))
      .returning({ id: t.artifactSets.id });
    await writeChildren(tx, row!.id, draft);
  },

  async setStatus(tx, slug, status) {
    await tx.update(t.artifactSets).set({ status }).where(eq(t.artifactSets.slug, slug));
  },

  async references(tx, slug) {
    const [row] = await tx
      .select({ status: t.artifactSets.status })
      .from(t.artifactSets)
      .where(eq(t.artifactSets.slug, slug));
    return row?.status === "published" ? [{ label: "已發布，要先改回草稿才能刪除" }] : [];
  },

  async remove(tx, slug) {
    await tx.delete(t.artifactSets).where(eq(t.artifactSets.slug, slug));
  },

  async cachePaths(_db, slug) {
    return ["/api/artifact", `/api/artifact/${slug}`];
  },
};
