import { test } from "node:test";
import assert from "node:assert/strict";
import { prepareProvider } from "./prepare-provider.mjs";

test("send only a public chain probe in parallel with the primary ERC-1271 call", async () => {
  const primary = Promise.withResolvers();
  const other = Promise.withResolvers();
  const seen = [], marks = [];
  const input = { to: "wallet", data: "private signature" };
  const adapter = prepareProvider({
    getChainId: async () => 97,
    call(args) { seen.push(args); return primary.promise; },
  }, {send(...args) { seen.push(args); return other.promise; }}, s => marks.push(s));
  assert.equal(await adapter.getChainId(), 97);
  assert.deepEqual(seen, []);
  const res = adapter.call(input);
  assert.deepEqual(seen, [input, ["eth_chainId", []]]);
  primary.resolve({data:"ok"});
  await Promise.resolve();
  assert.deepEqual(marks, []);
  other.resolve("0x61");
  assert.deepEqual(await res, {data:"ok"});
  assert.deepEqual(marks, ["secondary-ready"]);
});

test("reject mismatched or unavailable secondary, never mask primary errors", async () => {
  for (const id of ["0x38", null, "invalid", undefined]) {
    const adapter = prepareProvider({call: async () => ({data:"ok"})},
      {send: async () => { if (!id) throw Error("network"); return id; }},
      () => assert.fail("unexpected ready"));
    await assert.rejects(adapter.call({}), /conflict|network/);
  }
  const adapter = prepareProvider({call: async () => {throw Error("primary");}},
    {send: async () => "0x61"}, () => assert.fail("unexpected ready"));
  await assert.rejects(adapter.call({}), /primary/);
});
