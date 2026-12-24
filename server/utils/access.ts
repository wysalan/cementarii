import { createRemoteJWKSet, jwtVerify, type JWTVerifyGetKey } from "jose";

export type AccessIdentity = { email: string };

/**
 * 後台的頁面與 API：/dashboard、/api/dashboard 以及底下的路徑（不含 /dashboards 這類只是開頭相同的路徑）。
 * 頁面路由不分大小寫，/Dashboard 也會開啟後台，所以這裡也不分
 */
export const isAdminPath = (path: string) => /^\/(?:api\/)?dashboard(?:[/?#]|$)/i.test(path);

/** 會寫入資料的請求必須來自本站的頁面。瀏覽器一定會附上 Origin，其他網站無法偽造 */
export function isTrustedRequest(method: string, origin: string | undefined, host: string) {
  if (method === "GET" || method === "HEAD") return true;
  return !!origin && URL.canParse(origin) && new URL(origin).host === host;
}

const remoteKeys = new Map<string, JWTVerifyGetKey>();

/** Access 的公鑰；同一個 isolate 共用，jose 會自行快取並在金鑰輪替時重新抓取 */
function accessKeys(teamDomain: string) {
  let keys = remoteKeys.get(teamDomain);
  if (!keys) {
    keys = createRemoteJWKSet(new URL("/cdn-cgi/access/certs", teamDomain));
    remoteKeys.set(teamDomain, keys);
  }
  return keys;
}

/**
 * 驗證 Cloudflare Access 附在請求上的 JWT（Cf-Access-Jwt-Assertion），回傳登入者
 * @param teamDomain https://<team>.cloudflareaccess.com
 * @param aud Access 應用程式的 AUD Tag
 * @param keys 測試時傳入本機的公鑰
 */
export async function verifyAccessJwt(
  token: string,
  { teamDomain, aud, keys }: { teamDomain: string; aud: string; keys?: JWTVerifyGetKey },
): Promise<AccessIdentity> {
  if (!teamDomain || !aud) throw new Error("缺少 Access 的 team domain 或 AUD 設定");
  const { payload } = await jwtVerify(token, keys ?? accessKeys(teamDomain), {
    issuer: teamDomain,
    audience: aud,
    algorithms: ["RS256"],
    requiredClaims: ["exp"],
  });
  // Service Token 的 JWT 沒有 email；目前後台只開放站長本人登入
  if (typeof payload.email !== "string") throw new Error("JWT 沒有 email");
  return { email: payload.email };
}

declare module "h3" {
  interface H3EventContext {
    admin?: AccessIdentity;
  }
}
