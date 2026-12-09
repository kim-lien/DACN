import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";
import ts from "typescript";

const source = readFileSync(
  new URL("../src/api/client.ts", import.meta.url),
  "utf8",
);
const compiled = ts.transpileModule(source, {
  compilerOptions: {
    module: ts.ModuleKind.CommonJS,
    target: ts.ScriptTarget.ES2022,
  },
}).outputText;
function client(fetch) {
  const values = new Map([
      ["token", "old-token"],
      ["user", "existing-user"],
    ]),
    redirects = [];
  const sessionStorage = {
    getItem: (key) => values.get(key) ?? null,
    setItem: (key, value) => values.set(key, value),
    removeItem: (key) => values.delete(key),
  };
  const compiledModule = { exports: {} };
  vm.runInNewContext(compiled, {
    module: compiledModule,
    exports: compiledModule.exports,
    process: { env: {} },
    fetch,
    sessionStorage,
    window: {
      location: {
        pathname: "/customer/profile",
        search: "",
        replace: (url) => redirects.push(url),
      },
    },
  });
  return { api: compiledModule.exports.api, values, redirects };
}
const unauthorized = () => ({
  ok: false,
  status: 401,
  json: async () => ({ message: "Session expired" }),
});
test("an expired active session clears credentials and redirects to login", async () => {
  const state = client(async () => unauthorized());
  await assert.rejects(state.api("/account"), (error) => error.status === 401);
  assert.equal(state.values.has("token"), false);
  assert.equal(state.values.has("user"), false);
  assert.equal(state.redirects.length, 1);
  assert.match(state.redirects[0], /^\/login\?expired=1&returnTo=/);
});
test("a late unauthorized response cannot log out a newer session", async () => {
  let release;
  const response = new Promise((resolve) => (release = resolve)),
    state = client(() => response);
  const pending = state.api("/account");
  state.values.set("token", "new-token");
  state.values.set("user", "new-user");
  release(unauthorized());
  await assert.rejects(pending, (error) => error.status === 401);
  assert.equal(state.values.get("token"), "new-token");
  assert.equal(state.values.get("user"), "new-user");
  assert.deepEqual(state.redirects, []);
});
test("an aborted request does not expire the current session", async () => {
  const controller = new AbortController();
  const state = client(async () => {
    controller.abort();
    return unauthorized();
  });
  await assert.rejects(
    state.api("/account", { signal: controller.signal }),
    (error) => error.status === 401,
  );
  assert.equal(state.values.get("token"), "old-token");
  assert.deepEqual(state.redirects, []);
});
