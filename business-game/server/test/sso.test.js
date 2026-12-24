import { test } from "node:test";
import assert from "node:assert/strict";
import express from "express";

process.env.JWT_SECRET = "test";
process.env.MAIN_API_URL = "http://main.test/api";
const { default: User } = await import("../src/models/User.js");
const { default: routes } = await import("../src/routes/auth.js");

test("app login token creates a game session, bad token is rejected", async (t) => {
  const realFetch = globalThis.fetch;
  t.mock.method(globalThis, "fetch", async (url, opts) => {
    if (!String(url).startsWith("http://main.test")) return realFetch(url, opts);
    const ok = opts.headers.Authorization === "Bearer good";
    return new Response(JSON.stringify(ok ? { _id: "abc", name: "Sharad", email: "S@x.com" } : { message: "no" }), { status: ok ? 200 : 401 });
  });
  t.mock.method(User, "findOne", async () => null);
  t.mock.method(User, "create", async (v) => ({ _id: "g1", ...v }));
  const app = express().use(express.json()).use(routes).use((e, req, res, next) => res.status(e.status || 500).json({ message: e.message }));
  const server = app.listen(0);
  const post = (token) => realFetch(`http://127.0.0.1:${server.address().port}/app-login`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ token }) });
  const good = await post("good");
  assert.equal(good.status, 200);
  assert.equal((await good.json()).user.email, "s@x.com");
  assert.equal((await post("bad")).status, 401);
  server.close();
});
