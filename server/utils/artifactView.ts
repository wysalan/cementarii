import type { Db } from "../db/client";

/** 前台聖遺物頁的資料（單一語系）；drafts 為 true 時連草稿也讀（後台預覽用） */
export async function loadArtifactView(
  db: Db,
  slug: string,
  lang: Awaited<ReturnType<typeof getLocale>>,
  { drafts = false }: { drafts?: boolean } = {},
) {
  const artifact = await db.query.artifactSets.findFirst({
    where: (a, { and, eq }) =>
      drafts ? eq(a.slug, slug) : and(eq(a.slug, slug), eq(a.status, "published")),
    columns: { status: false, sourceRefs: false, createdAt: false, updatedAt: false },
    with: {
      i18n: {
        where: (t, { eq }) => eq(t.locale, lang),
        columns: { setId: false, locale: false },
      },
      pieces: {
        orderBy: (t, { asc }) => [asc(t.slot)],
        columns: { setId: false },
        with: {
          i18n: {
            where: (t, { eq }) => eq(t.locale, lang),
            columns: { setId: false, slot: false, locale: false },
          },
        },
      },
    },
  });

  if (!artifact) return null;

  const { pieces, ...rest } = artifact;

  return {
    ...flattenI18n(rest),
    pieces: pieces.map(flattenI18n),
  };
}
