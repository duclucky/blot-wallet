import { ethers as E } from "ethers";
import assert from "node:assert/strict";
import * as X from "./common.mjs";
export { factory, fa, impl } from "./factory.mjs";
import { sponsored } from "./sponsored.mjs";
import { initCode } from "./factory.mjs";
import {limit,price,selfPaid} from "./bundler.mjs";
export {limit,price};
export const cap=String(limit*price);
export function parseUnits(s) {
  if (typeof s !== "string" || !/^(0|[1-9][0-9]{0,13})(\.[0-9]{1,6})?$/.test(s))
    throw Error("amount");
  const n = E.parseUnits(s, 6);
  if (n <= 0n || n > 0xffffffffffffffffn) throw Error("amount");
  return String(n);
}
export function display(n) {
  return E.formatUnits(n, 6).replace(/\.0$/, "");
}
export function recipient(x, from) {
  if (typeof x !== "string" || !/^0x[0-9a-fA-F]{40}$/.test(x))
    throw Error("recipient");
  let a;
  try {
    a = E.getAddress(x);
  } catch {
    throw Error("recipient");
  }
  if (a === E.ZeroAddress || a === E.getAddress(from)) throw Error("recipient");
  return a;
}
export function operation(r) {
  assert.equal(r.chain, 97);
  assert.equal(r.cap, r.sponsored ? "0" : cap);
  assert.equal(recipient(r.to, r.sender), r.to);
  assert.equal(parseUnits(display(r.units)), r.units);
  assert.equal(typeof r.active, "boolean");
  assert(/^\d+$/.test(r.nonce) && (r.active || r.nonce === "0"));
  const op = X.unsigned(r.sender, X.pack(X.T, X.payment(r.to, r.input)));
  op.nonce = r.nonce;
  op.initCode = initCode(r.owner, r.active);
  op.accountGasLimits = E.solidityPacked(
    ["uint128", "uint128"],
    [850000n, 1550000n],
  );
  return r.sponsored ? sponsored(op,r.until) : selfPaid(op);
}
export function confirm(plan, request, now) {
  if (!plan || plan.expires <= now) throw Error("expired");
  for (const k of [
    "sender",
    "to",
    "units",
    "chain",
    "cap",
    "active",
    "nonce",
    "digest", "sponsored", "until",
  ])
    assert.equal(request[k], plan[k]);
  const op = operation(plan);
  assert.equal(X.digest(op), plan.digest);
  if (request.input) assert.deepEqual(request.input, plan.input);
  return op;
}
