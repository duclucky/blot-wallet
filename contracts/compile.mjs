// Compiles the account and factory with the settings used for the deployment,
// then checks that this source produces the implementation the wallet pins.
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import assert from "node:assert/strict";
import solc from "solc";
import { createEVM } from "@ethereumjs/evm";
import { Hardfork, Mainnet, createCustomCommon } from "@ethereumjs/common";
import { createAddressFromString } from "@ethereumjs/util";
import { keccak256 } from "ethers";

const here = dirname(fileURLToPath(import.meta.url));
const require = createRequire(import.meta.url);
const source = (p) => readFileSync(p, "utf8");
const input = {
  language: "Solidity",
  sources: { "Factory.sol": { content: source(join(here, "Factory.sol")) } },
  settings: {
    evmVersion: "cancun",
    optimizer: { enabled: true, runs: 80 },
    viaIR: true,
    outputSelection: {
      "*": { "*": ["abi", "evm.bytecode.object", "evm.deployedBytecode"] },
    },
  },
};
const result = JSON.parse(
  solc.compile(JSON.stringify(input), {
    import: (name) => ({
      contents: source(name === "PQAccount.sol" ? join(here, name) : require.resolve(name)),
    }),
  }),
);
for (const e of result.errors ?? [])
  if (e.severity === "error") throw Error(e.formattedMessage);
const out = join(here, "../out/contracts");
mkdirSync(out, { recursive: true });
const built = {};
for (const file of ["Factory.sol", "PQAccount.sol"])
  for (const [name, { abi, evm }] of Object.entries(result.contracts[file])) {
    assert(evm.deployedBytecode.object.length / 2 <= 24576);
    built[name] = "0x" + evm.bytecode.object;
    writeFileSync(join(out, name + ".json"), JSON.stringify({ abi, bytecode: built[name] }));
  }

// Run the constructor at the deployed address on chain 97. Immutable values,
// such as the EIP-712 domain, then match the live contract byte for byte.
const pinned = source(join(here, "../net/factory.mjs"));
const live = source(join(here, "../net/runtime.mjs"));
const at = /impl\s*=\s*"(0x[0-9a-fA-F]{40})"/.exec(pinned)[1];
const want = /implCodeHash:\s*"(0x[0-9a-f]{64})"/.exec(live)[1];
const common = createCustomCommon({ chainId: 97 }, Mainnet, { hardfork: Hardfork.Cancun });
const evm = await createEVM({ common });
const run = await evm.runCode({
  code: Buffer.from(built.MLDSA65Account.slice(2), "hex"),
  to: createAddressFromString(at),
  gasLimit: 30000000n,
});
assert(!run.exceptionError, String(run.exceptionError?.error));
const got = keccak256(run.returnValue);
console.log("implementation", at);
console.log("pinned code hash ", want);
console.log("compiled code hash", got);
assert.equal(got, want, "This source does not match the deployed implementation");
console.log("This source matches the implementation the wallet pins.");
