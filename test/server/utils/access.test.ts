import assert from "node:assert/strict";
import { test } from "node:test";
import { createLocalJWKSet, exportJWK, generateKeyPair, SignJWT } from "jose";
import { isAdminPath, isTrustedRequest, verifyAccessJwt } from "../../../server/utils/access";

const TEAM = "https://example.cloudflareaccess.com";
const AUD = "test-aud";

const signer = await generateKeyPair("RS256");
const other = await generateKeyPair("RS256");
const keys = createLocalJWKSet({
  keys: [{ ...(await exportJWK(signer.publicKey)), kid: "k1", alg: "RS256" }],
});

function sign(
  claims: Record<string, unknown> = { email: "admin@example.com" },
  { iss = TEAM, aud = AUD, exp = "1h", key = signer.privateKey } = {},
) {
  return new SignJWT(claims)
    .setProtectedHeader({ alg: "RS256", kid: "k1" })
    .setIssuer(iss)
    .setAudience(aud)
    .setIssuedAt()
    .setExpirationTime(exp)
    .sign(key);
}

const verify = (token: string) => verifyAccessJwt(token, { teamDomain: TEAM, aud: AUD, keys });

test("有效的 JWT 回傳登入者的 email", async () => {
  assert.deepEqual(await verify(await sign()), { email: "admin@example.com" });
});

test("aud、issuer 不符、過期或不是 Access 簽發的 JWT 都會被拒絕", async () => {
  await assert.rejects(verify(await sign(undefined, { aud: "other-aud" })));
  await assert.rejects(verify(await sign(undefined, { iss: "https://evil.cloudflareaccess.com" })));
  await assert.rejects(verify(await sign(undefined, { exp: "-1m" })));
  await assert.rejects(verify(await sign(undefined, { key: other.privateKey })));
});

test("沒有 email 的 JWT（Service Token）會被拒絕", async () => {
  await assert.rejects(verify(await sign({ common_name: "client-id" })));
});

test("缺少 team domain 或 AUD 設定時一律拒絕", async () => {
  const token = await sign();
  await assert.rejects(verifyAccessJwt(token, { teamDomain: "", aud: AUD, keys }));
  await assert.rejects(verifyAccessJwt(token, { teamDomain: TEAM, aud: "", keys }));
});

test("寫入請求只接受本站頁面送出的", () => {
  const host = "cementarii.net";
  assert.equal(isTrustedRequest("GET", undefined, host), true);
  assert.equal(isTrustedRequest("POST", "https://cementarii.net", host), true);
  assert.equal(isTrustedRequest("PUT", "http://localhost:3000", "localhost:3000"), true);
  for (const origin of [
    undefined,
    "null",
    "https://evil.example",
    "https://cementarii.net.evil.example",
    "https://assets.cementarii.net",
    "https://cementarii.net:8443",
  ])
    assert.equal(isTrustedRequest("POST", origin, host), false, String(origin));
});

test("isAdminPath 只比對 /dashboard 與 /api/dashboard 底下的路徑", () => {
  for (const p of [
    "/dashboard",
    "/dashboard/",
    "/dashboard/characters/1",
    "/dashboard?x=1",
    "/Dashboard",
    "/api/dashboard",
    "/api/dashboard/characters",
  ])
    assert.equal(isAdminPath(p), true, p);
  for (const p of [
    "/",
    "/dashboards",
    "/dashboard-x",
    "/api/character",
    "/api/dashboards",
    "/character/dashboard",
  ])
    assert.equal(isAdminPath(p), false, p);
});
