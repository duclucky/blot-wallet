import { test, before } from "node:test";
import assert from "node:assert/strict";
import { createEVM } from "@ethereumjs/evm";
import { Hardfork, Mainnet, createCustomCommon } from "@ethereumjs/common";
import { createAddressFromString, hexToBytes, bytesToHex } from "@ethereumjs/util";
import { ethers as E } from "ethers";
import { compile } from "./build.mjs";
import { DEPLOYER, SALT, STATEMENT, STATEMENT_HASH } from "../net/statement.mjs";

const ACL = "0x9Adac873Ae2f737AF011f0778305Cff0B220ac36";
const EXECUTOR = "0x24f6bBCd97E2FE90E43cb9C32B89A9828d8Ece08";
const OWNER = "0x" + "11".repeat(20), STRANGER = "0x" + "22".repeat(20), VIEWER = "0x" + "33".repeat(20);
// A payment handle ends in its type and a version byte. Type 5 is a 64-bit amount.
const payment = (n, type = "05") => "0x" + E.id("payment" + n).slice(2, 62) + type + "00";
const rising = (list) => [...list].sort((a, b) => (BigInt(a) < BigInt(b) ? -1 : 1));
const DEPLOYER_CODE = "0x7fffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffe03601600081602082378035828234f58015156039578182fd5b8082525050506014600cf3";
let evm, code, statement, acl, executor, account;
const at = (a) => createAddressFromString(a.toLowerCase());

async function send(from, to, abi, name, args) {
  const r = await evm.runCall({
    caller: at(from), to: at(to), gasLimit: 9000000n,
    data: hexToBytes(abi.encodeFunctionData(name, args)),
  });
  const out = bytesToHex(r.execResult.returnValue);
  if (r.execResult.exceptionError) {
    const known = [statement, acl, executor].map((i) => { try { return i.parseError(out)?.name; } catch {} }).find(Boolean);
    throw Error(known ?? "failed");
  }
  return { value: abi.decodeFunctionResult(name, out).toArray()[0], logs: r.execResult.logs ?? [] };
}
const clear = async (h) => (await send(STRANGER, EXECUTOR, executor, "clear", [h])).value;
const reads = async (h, who) => (await send(STRANGER, ACL, acl, "persistAllowed", [h, who])).value;
async function pay(n, units, who = OWNER, type) {
  const h = payment(n, type);
  await send(STRANGER, EXECUTOR, executor, "put", [h, units]);
  await send(STRANGER, ACL, acl, "give", [h, who]);
  return h;
}
// The account lends each amount to the contract, then asks for the statement.
function prove(parts, name, args) {
  const calls = parts.map((h) => [ACL, acl.encodeFunctionData("allowTransient", [h, STATEMENT])]);
  return send(STRANGER, OWNER, account, "run", [[...calls, [STATEMENT, statement.encodeFunctionData(name, args)]]]);
}

before(async () => {
  const built = compile(["Statement.sol", "Mocks.sol"]);
  [statement, acl, executor, account] = ["Statement", "MockACL", "MockExecutor", "MockAccount"].map((n) => new E.Interface(built[n].abi));
  evm = await createEVM({ common: createCustomCommon({ chainId: 97 }, Mainnet, { hardfork: Hardfork.Cancun }) });
  const put = (a, hex) => evm.stateManager.putCode(at(a), hexToBytes(hex));
  await put(ACL, built.MockACL.runtime);
  await put(EXECUTOR, built.MockExecutor.runtime);
  await put(OWNER, built.MockAccount.runtime);
  // The public deployer, byte for byte as it stands on BSC Testnet.
  await put(DEPLOYER, DEPLOYER_CODE);
  const r = await evm.runCall({ caller: at(STRANGER), to: at(DEPLOYER), gasLimit: 9000000n, data: hexToBytes(E.concat([SALT, built.Statement.bytecode])) });
  assert(!r.execResult.exceptionError);
  code = bytesToHex(await evm.stateManager.getCode(at(STATEMENT)));
});

test("the public deployer puts exactly the pinned code at the pinned address", () => {
  assert.equal(E.keccak256(code), STATEMENT_HASH);
});
test("a total gives the reader the sum and none of the payments", async () => {
  const parts = rising([await pay(1, 4500000), await pay(2, 1), await pay(3, 2n ** 64n - 1n)]);
  const { value, logs } = await prove(parts, "total", [parts, VIEWER]);
  const [result] = E.AbiCoder.defaultAbiCoder().decode(["bytes32"], value);
  // Larger than one payment can ever be: the sum does not wrap around.
  assert.equal(await clear(result), 2n ** 64n + 4500000n);
  assert(await reads(result, VIEWER) && await reads(result, STATEMENT));
  for (const h of parts) assert(!(await reads(h, VIEWER)) && !(await reads(h, STATEMENT)));
  assert(!(await reads(result, STRANGER)));
  const event = statement.parseLog({ topics: logs.at(-1)[1].map((x) => bytesToHex(x)), data: bytesToHex(logs.at(-1)[2]) });
  assert.deepEqual([...event.args].map(String), [E.getAddress(OWNER), E.getAddress(VIEWER), result, "0", parts.join()]);
});
test("a floor gives the reader yes or no and never the sum", async () => {
  const parts = rising([await pay(4, 3000000), await pay(5, 2000000)]);
  for (const [floor, answer] of [[5000000n, 1n], [5000001n, 0n], [1n, 1n]]) {
    const { value, logs } = await prove(parts, "atLeast", [parts, floor, VIEWER]);
    const [result] = E.AbiCoder.defaultAbiCoder().decode(["bytes32"], value);
    assert.equal(await clear(result), answer);
    assert.equal(result.slice(62, 64), "00");
    assert(await reads(result, VIEWER));
    assert.equal(statement.parseLog({ topics: logs.at(-1)[1].map((x) => bytesToHex(x)), data: bytesToHex(logs.at(-1)[2]) }).args.floor, floor);
  }
});
test("a payment cannot count twice, and lists stay between one and ten", async () => {
  const parts = rising([await pay(6, 10), await pay(7, 20)]);
  for (const bad of [[parts[0], parts[0]], [parts[1], parts[0]], [], [E.ZeroHash]])
    await assert.rejects(prove(parts, "total", [bad, VIEWER]), { message: "Parts" });
  const ten = rising(await Promise.all(Array.from({ length: 10 }, (_, i) => payment("t" + i))));
  for (let i = 0; i < 10; i++) await pay("t" + i, 7);
  const { value } = await prove(ten, "total", [ten, VIEWER]);
  assert.equal(await clear(E.AbiCoder.defaultAbiCoder().decode(["bytes32"], value)[0]), 70n);
  const eleven = rising([...ten, await pay("t10", 7)]);
  await assert.rejects(prove(eleven, "total", [eleven, VIEWER]), { message: "Parts" });
});
test("nobody can use a payment that is not theirs", async () => {
  const theirs = await pay(8, 99, STRANGER), mine = await pay(9, 1);
  // The account itself may not lend it, and lending is the only way in.
  await assert.rejects(prove([theirs], "total", [[theirs], VIEWER]), { message: "SenderNotAllowed" });
  await assert.rejects(send(STRANGER, OWNER, account, "run", [[[STATEMENT, statement.encodeFunctionData("total", [[theirs], VIEWER])]]]), { message: "SenderNotAllowedToUseHandle" });
  await assert.rejects(send(STRANGER, STATEMENT, statement, "total", [[mine], VIEWER]), { message: "SenderNotAllowedToUseHandle" });
  // The owner may use it, but has not lent it to the contract.
  await assert.rejects(send(STRANGER, OWNER, account, "run", [[[STATEMENT, statement.encodeFunctionData("total", [[mine], VIEWER])]]]), { message: "NotAllowed" });
});
test("only payment amounts, a real reader and a real floor are accepted", async () => {
  const flag = await pay(10, 1, OWNER, "00"), mine = await pay(11, 5);
  await assert.rejects(prove([flag], "total", [[flag], VIEWER]), { message: "WrongType" });
  for (const who of [E.ZeroAddress, OWNER]) await assert.rejects(prove([mine], "total", [[mine], who]), { message: "Viewer" });
  await assert.rejects(prove([mine], "atLeast", [[mine], 0, VIEWER]), { message: "Floor" });
});
