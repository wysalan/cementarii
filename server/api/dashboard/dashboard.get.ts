import { and, desc, eq, isNull } from "drizzle-orm";
import { missingCharacterData } from "#shared/admin/dashboard";

export default defineEventHandler(async (event) => {
  const db = useAdminDb(event);
  const t = tables;

  const [characters, weapons, artifacts, materials, rows] = await Promise.all([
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
    db
      .select({ id: t.materials.id, name: t.materialI18n.name })
      .from(t.materials)
      .leftJoin(
        t.materialI18n,
        and(eq(t.materialI18n.materialId, t.materials.id), eq(t.materialI18n.locale, "zh-TW")),
      )
      .where(isNull(t.materialI18n.sources))
      .orderBy(t.materials.id),
    db.query.characters.findMany({
      columns: { slug: true },
      orderBy: (c, { asc }) => asc(c.slug),
      with: {
        i18n: {
          columns: { name: true, glossary: true },
          where: (i, { eq }) => eq(i.locale, "zh-TW"),
        },
        abilities: {
          columns: { kind: true, isEnhanced: true },
          orderBy: (a, { asc }) => [asc(a.kind), asc(a.sortOrder), asc(a.isEnhanced)],
          with: {
            i18n: {
              columns: { name: true, description: true },
              where: (i, { eq }) => eq(i.locale, "zh-TW"),
            },
          },
        },
      },
    }),
  ]);
  type Issue = { slug: string; name: string | null; details: string[] };
  const quotes: Issue[] = [];
  const links: Issue[] = [];
  for (const row of rows) {
    const text = row.i18n[0];
    const missing = missingCharacterData(
      row.abilities.map((a) => ({
        kind: a.kind,
        isEnhanced: a.isEnhanced,
        name: a.i18n[0]?.name ?? "",
        description: a.i18n[0]?.description ?? "",
      })),
      text?.glossary ?? null,
    );
    const item = { slug: row.slug, name: text?.name ?? null };
    if (missing.quotes.length) quotes.push({ ...item, details: missing.quotes });
    if (missing.links.length) links.push({ ...item, details: missing.links });
  }
  return { drafts: { characters, weapons, artifacts }, missing: { quotes, materials, links } };
});
