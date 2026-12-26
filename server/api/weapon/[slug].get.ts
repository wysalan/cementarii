export default defineCachedEventHandler(async (event) => {
  const db = useDb(event);
  const slug = getRouterParam(event, "slug")!;
  const lang = await getLocale(event);

  const weapon = await loadWeaponView(db, slug, lang);
  if (!weapon) {
    throw createError({ statusCode: 404, statusMessage: "Weapon not found" });
  }
  return weapon;
}, API_CACHE);
