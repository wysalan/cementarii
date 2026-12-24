// 後台的登入檢查：
// - /api/dashboard：Cloudflare Access 已在邊緣擋下未登入的請求，這裡再驗證一次 JWT，
//   避免從漏設的入口（例如之後新增的網域）直接進入後台
// - /dashboard：不經過 Access，沒有登入就當成不存在的頁面；要登入得從 /celestia 進入
export default defineEventHandler(async (event) => {
  if (!isAdminPath(event.path)) return;

  // Access 的 cookie 可能隨其他網站發出的請求送出，JWT 有效不代表請求來自後台頁面
  if (!isTrustedRequest(event.method, getHeader(event, "origin"), getRequestHost(event)))
    throw createError({ statusCode: 403, message: "請求來源不符" });

  if (import.meta.dev) {
    event.context.admin = { email: "dev@localhost" };
    return;
  }

  const denied = /^\/api\//i.test(event.path)
    ? createError({ statusCode: 403 })
    : createError({ statusCode: 404, statusMessage: `Page not found: ${event.path}` });

  // 標頭與 cookie 是同一份 JWT，標頭只有經過 Access 的路徑才有
  const token = getHeader(event, "cf-access-jwt-assertion") ?? getCookie(event, "CF_Authorization");
  if (!token) throw denied;

  const { ACCESS_TEAM_DOMAIN, ACCESS_AUD } = event.context.cloudflare.env;
  try {
    event.context.admin = await verifyAccessJwt(token, {
      teamDomain: ACCESS_TEAM_DOMAIN,
      aud: ACCESS_AUD,
    });
  } catch {
    throw denied;
  }
});
