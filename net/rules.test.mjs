import { test } from "node:test";
import assert from "node:assert/strict";
import { ethers as E } from "ethers";
import * as X from "./common.mjs";
import {
  parseUnits,
  recipient,
  operation,
  factory,
  fa,
  confirm,
  display,
} from "./rules.mjs";
const a = E.getAddress("0x" + "ac".repeat(20)),
  b = E.getAddress("0x" + "b1".repeat(20));
const r = {
  sender: a,
  owner: E.id("owner"),
  to: b,
  units: "37000",
  nonce: "0",
  active: false,
  chain: 97,
  cap: "225000000000000",
  input: [E.id("handle"), "0x54"],
};
test("exact six-decimal units across uint64 range", () => {
  for (const [s, n] of [
    ["0.000001", "1"],
    ["0.037", "37000"],
    ["18446744073709.551615", "18446744073709551615"],
  ]) {
    assert.equal(parseUnits(s), n);
    assert.equal(display(n), s);
  }
  for (const x of [
    "0",
    "0.0",
    "01",
    "-1",
    "+4",
    ".1",
    "3.",
    "1e-2",
    "0.0000001",
    "18446744073709.551616",
    "1,234",
    "",
    1,
  ])
    assert.throws(() => parseUnits(x));
});
test("normalize address but reject malformed, bad checksum, self and zero", () => {
  assert.equal(recipient(b.toLowerCase(), a), b);
  for (const t of [
    E.ZeroAddress,
    a,
    "0x123",
    b.replace(/[A-F]/, (x) => x.toLowerCase()),
    "abc.eth",
  ])
    assert.throws(() => recipient(t, a));
});
test("first use deploys the right account, next operation uses actual nonce", () => {
  const first = operation(r),
    next = operation({ ...r, active: true, nonce: "8" });
  assert.equal(E.getAddress(E.dataSlice(first.initCode, 0, 20)), factory);
  assert.equal(
    fa.decodeFunctionData("create", E.dataSlice(first.initCode, 20))[0],
    r.owner,
  );
  assert.equal(next.initCode, "0x");
  assert.equal(next.nonce, "8");
  assert.throws(() => operation({ ...r, nonce: "1" }));
  assert.equal(next.callData, X.pack(X.T, X.payment(b, r.input)));
});
test("review binds sender, network, activation, amount, destination, proof and expiry", () => {
  const draft = { ...r, expires: 101, digest: X.digest(operation(r)) };
  confirm(draft, { ...draft }, 100);
  for (const change of [
    { sender: b },
    { active: true },
    { chain: 56 },
    { units: "37100" },
    { to: X.EP },
    { input: [E.id("changed"), "0x54"] },
    { nonce: "1" },
    { cap: "1" },
    { digest: E.ZeroHash },
  ])
    assert.throws(() => confirm(draft, { ...draft, ...change }, 100));
  assert.throws(() => confirm(draft, draft, 101));
});
