export default defineCachedEventHandler(async (event) => {
  const db = useDb(event);
  const slug = getRouterParam(event, "slug")!;
  const lang = await getLocale(event);

  const character = await loadCharacterView(db, slug, lang);
  if (!character) {
    throw createError({ statusCode: 404, statusMessage: "Character not found" });
  }
  return character;
}, API_CACHE);
