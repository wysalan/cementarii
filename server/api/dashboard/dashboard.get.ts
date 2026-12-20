import { and, desc, eq } from "drizzle-orm";

/** 後台首頁的待處理事項（目前只列草稿） */
export default defineEventHandler(async (event) => {
  const db = useAdminDb(event);
  const t = tables;

  const [characters, weapons, artifacts] = await Promise.all([
    db
      .select({
        slug: t.characters.slug,
        name: t.characterI18n.name,
        updatedAt: t.characters.updatedAt,
      })
      .from(t.characters)
      .leftJoin(
        t.characterI18n,
        and(eq(t.characterI18n.characterId, t.characters.id), eq(t.characterI18n.locale, "zh-TW")),
      )
      .where(eq(t.characters.status, "draft"))
      .orderBy(desc(t.characters.updatedAt)),
    db
      .select({ slug: t.weapons.slug, name: t.weaponI18n.name, updatedAt: t.weapons.updatedAt })
      .from(t.weapons)
      .leftJoin(
        t.weaponI18n,
        and(eq(t.weaponI18n.weaponId, t.weapons.id), eq(t.weaponI18n.locale, "zh-TW")),
      )
      .where(eq(t.weapons.status, "draft"))
      .orderBy(desc(t.weapons.updatedAt)),
    db
      .select({
        slug: t.artifactSets.slug,
        name: t.artifactSetI18n.name,
        updatedAt: t.artifactSets.updatedAt,
      })
      .from(t.artifactSets)
      .leftJoin(
        t.artifactSetI18n,
        and(eq(t.artifactSetI18n.setId, t.artifactSets.id), eq(t.artifactSetI18n.locale, "zh-TW")),
      )
      .where(eq(t.artifactSets.status, "draft"))
      .orderBy(desc(t.artifactSets.updatedAt)),
  ]);
  return { drafts: { characters, weapons, artifacts } };
});
