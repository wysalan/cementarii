/** 後台預覽：和前台武器 API 相同的資料，包含草稿、不經過快取 */
export default defineEventHandler(async (event) => {
  const slug = getRouterParam(event, "slug")!;
  const lang = await getLocale(event);
  const data = await loadWeaponView(useAdminDb(event), slug, lang, { drafts: true });
  if (!data) throw createError({ statusCode: 404, message: "找不到這筆資料" });
  return data;
});
