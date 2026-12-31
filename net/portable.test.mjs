import { test } from "node:test";
import assert from "node:assert/strict";
import { Wallet, Interface, ZeroAddress } from "ethers";
import { epABI, onchainCall, unsigned, T } from "./common.mjs";
import { tag } from "./policy.mjs";
import { RoutePool } from "./recovery.mjs";
test("two gas profiles encode different EntryPoint beneficiaries", () => {
  const call = unsigned(T, "0x");
  const ep = new Interface(epABI);
  for (let i = 0; i < 2; i++) {
    const sponsor = Wallet.createRandom().address;
    const [, actual] = ep.decodeFunctionData(
      "handleOps",
      onchainCall(call, sponsor),
    );
    assert.equal(actual, sponsor);
    assert.notEqual(actual, ZeroAddress);
  }
});
test("read batches are permitted, mixed broadcasts denied before transport", () => {
  const url = "https://bsc-testnet.bnbchain.org/";
  const batch = (a, b) => JSON.stringify([{ method: a }, { method: b }]);
  assert.equal(
    tag(url, "POST", batch("eth_getCode", "eth_call")),
    "eth_getCode+eth_call",
  );
  assert.throws(() =>
    tag(url, "POST", batch("eth_call", "eth_sendRawTransaction")),
  );
  assert.throws(() =>
    tag(
      "https://ethereum-sepolia-rpc.publicnode.com/",
      "POST",
      JSON.stringify({ method: "eth_sendRawTransaction" }),
    ),
  );
});
test("an interrupted read can recover but a POST lost during recovery is not duplicated", async () => {
  let reads = 0,
    proofs = 0,
    rejectProof;
  const pool = new RoutePool((g) => ({
    async request(q) {
      if (q.url.includes("input-proof")) {
        proofs++;
        return new Promise((_, reject) => (rejectProof = reject));
      }
      reads++;
      if (g === 1) throw Error("timeout");
      return { status: 200 };
    },
    close() {
      rejectProof?.(new Error("reset"));
    },
  }));
  const a = pool.run({
    headers: {},
    url: "https://relayer.testnet.zama.org/v2/input-proof",
    method: "POST",
  });
  const b = pool.run({
    headers: {},
    url: "https://bsc-testnet.bnbchain.org/",
    method: "POST",
    body: JSON.stringify({ method: "eth_getCode" }),
  });
  await assert.rejects(a);
  assert.equal((await b).status, 200);
  assert.equal(reads, 2);
  assert.equal(proofs, 1);
  pool.close();
});
