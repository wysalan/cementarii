import { and, eq, sql } from "drizzle-orm";

export default defineCachedEventHandler(async (event) => {
  const db = useDb(event);
  const id = Number(getRouterParam(event, "id"));
  const lang = await getLocale(event);

  // 不是整數的 ID 直接當成找不到，不送進資料庫查詢
  const material = Number.isSafeInteger(id)
    ? await db.query.materials.findFirst({
        where: (m, { eq }) => eq(m.id, id),
        columns: { sourceRefs: false, createdAt: false },
        with: {
          i18n: {
            where: (t, { eq }) => eq(t.locale, lang),
            columns: { materialId: false, locale: false },
          },
        },
      })
    : undefined;

  if (!material) {
    throw createError({ statusCode: 404, statusMessage: "Material not found" });
  }

  // 同一素材可能用在多個階段。只取公開項目和目前語系的名稱。
  const {
    characters: c,
    characterCosts: cc,
    characterI18n: ci,
    weapons: w,
    weaponCosts: wc,
    weaponI18n: wi,
  } = tables;
  const [characters, weapons] = await Promise.all([
    db
      .selectDistinct({
        slug: c.slug,
        name: ci.name,
        icon: sql<string>`${c.images}->>'icon'`,
        updatedAt: c.updatedAt,
      })
      .from(cc)
      .innerJoin(c, eq(c.id, cc.characterId))
      .innerJoin(ci, and(eq(ci.characterId, c.id), eq(ci.locale, lang)))
      .where(and(eq(cc.materialId, id), eq(c.status, "published")))
      .orderBy(ci.name, c.slug),
    db
      .selectDistinct({
        slug: w.slug,
        name: wi.name,
        icon: sql<string>`${w.images}->>'icon'`,
        updatedAt: w.updatedAt,
      })
      .from(wc)
      .innerJoin(w, eq(w.id, wc.weaponId))
      .innerJoin(wi, and(eq(wi.weaponId, w.id), eq(wi.locale, lang)))
      .where(and(eq(wc.materialId, id), eq(w.status, "published")))
      .orderBy(wi.name, w.slug),
  ]);
  return { ...flattenI18n(material), usedBy: { characters, weapons } };
}, API_CACHE);
