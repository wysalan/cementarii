import assert from "node:assert/strict";
import { test } from "node:test";
import { isAdminLoginResponse, useAdminApi } from "../../../app/composables/useAdminApi";

test("後台辨識 HTTP 200 的登入頁與重新導向，不影響 JSON 及空回應", () => {
  assert.ok(
    isAdminLoginResponse(
      new Response("Login", { headers: { "content-type": "text/html; charset=utf-8" } }),
    ),
  );
  assert.ok(
    isAdminLoginResponse(Object.assign(new Response(), { _data: " <!doctype html><html>" })),
  );
  assert.ok(isAdminLoginResponse(Response.redirect("https://example.com")));
  assert.ok(isAdminLoginResponse({ type: "opaqueredirect" } as Response));
  assert.ok(isAdminLoginResponse({ redirected: true } as Response));
  assert.equal(isAdminLoginResponse(Response.json({ message: "<html>" })), false);
  assert.equal(isAdminLoginResponse(new Response(null, { status: 204 })), false);
});

test("儲存時收到登入頁會拒絕回傳，提示重新登入，避免以 HTML 覆蓋表單", async (t) => {
  const messages: string[] = [];
  const globals = globalThis as Record<string, unknown>;
  const originalFetch = globals.$fetch;
  const originalToast = globals.useToast;
  t.after(() => {
    globals.$fetch = originalFetch;
    globals.useToast = originalToast;
  });
  globals.useToast = () => ({ add: ({ id }: { id: string }) => messages.push(id) });
  globals.$fetch = {
    raw: async (_url: string, options: RequestInit) => {
      assert.equal(options.redirect, "manual");
      return new Response("Access", { headers: { "content-type": "text/html" } });
    },
  };
  await assert.rejects(useAdminApi()("versions", { method: "POST" }), /登入已過期/);
  assert.deepEqual(messages, ["admin-session"]);
});
