import { and, eq, ne } from "drizzle-orm";

function suggestions(values: (string | null)[]) {
  const unique = new Set(values.map((value) => value?.trim() ?? ""));
  unique.delete("");
  return [...unique].sort((a, b) => a.localeCompare(b, "zh-TW"));
}

export default defineEventHandler(async (event) => {
  const { exclude } = getQuery(event);
  const { characters, characterI18n } = tables;
  const rows = await useAdminDb(event)
    .selectDistinct({ code: characters.association, region: characterI18n.region })
    .from(characters)
    .leftJoin(
      characterI18n,
      and(eq(characterI18n.characterId, characters.id), eq(characterI18n.locale, "zh-TW")),
    )
    .where(typeof exclude === "string" ? ne(characters.slug, exclude) : undefined);
  return {
    codes: suggestions(rows.map((row) => row.code)),
    regions: suggestions(rows.map((row) => row.region)),
  };
});
