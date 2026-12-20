/** 後台預覽：和前台角色 API 相同的資料，包含草稿、不經過快取 */
export default defineEventHandler(async (event) => {
  const slug = getRouterParam(event, "slug")!;
  const lang = await getLocale(event);
  const character = await loadCharacterView(useAdminDb(event), slug, lang, { drafts: true });
  if (!character) throw createError({ statusCode: 404, message: "找不到這個角色" });
  return character;
});
