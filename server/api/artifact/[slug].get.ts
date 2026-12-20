export default defineCachedEventHandler(async (event) => {
  const db = useDb(event);
  const slug = getRouterParam(event, "slug")!;
  const lang = await getLocale(event);

  const artifact = await loadArtifactView(db, slug, lang);
  if (!artifact) {
    throw createError({ statusCode: 404, statusMessage: "Artifact not found" });
  }
  return artifact;
}, API_CACHE);
