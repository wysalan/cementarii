import type { Db } from "../db/client";

/** 前台武器頁的資料（單一語系）；drafts 為 true 時連草稿也讀（後台預覽用） */
export async function loadWeaponView(
  db: Db,
  slug: string,
  lang: Awaited<ReturnType<typeof getLocale>>,
  { drafts = false }: { drafts?: boolean } = {},
) {
  const weapon = await db.query.weapons.findFirst({
    where: (w, { and, eq }) =>
      drafts ? eq(w.slug, slug) : and(eq(w.slug, slug), eq(w.status, "published")),
    columns: { status: false, sourceRefs: false, createdAt: false, updatedAt: false },
    with: {
      i18n: {
        where: (t, { eq }) => eq(t.locale, lang),
        columns: { weaponId: false, locale: false },
      },
      costs: {
        orderBy: (t, { asc }) => [asc(t.stage), asc(t.materialId)],
        columns: { weaponId: false, materialId: false },
        with: {
          material: {
            columns: { id: true, rarity: true, icon: true },
            with: {
              i18n: {
                where: (t, { eq }) => eq(t.locale, lang),
                columns: { name: true },
              },
            },
          },
        },
      },
    },
  });

  if (!weapon) return null;

  const { costs, ...rest } = weapon;

  return {
    ...flattenI18n(rest),
    costs: groupByStage(costs),
  };
}
