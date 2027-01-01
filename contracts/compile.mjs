// Compiles the contracts with the settings used for the deployment, then checks
// that this source produces the code the wallet pins.
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import assert from "node:assert/strict";
import { createEVM } from "@ethereumjs/evm";
import { Hardfork, Mainnet, createCustomCommon } from "@ethereumjs/common";
import { createAddressFromString } from "@ethereumjs/util";
import { getCreate2Address, keccak256 } from "ethers";
import { compile } from "./build.mjs";
import { DEPLOYER, SALT, STATEMENT, STATEMENT_HASH } from "../net/statement.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const source = (p) => readFileSync(p, "utf8");
const built = compile(["Factory.sol", "Statement.sol"]);
const out = join(here, "../out/contracts");
mkdirSync(out, { recursive: true });
for (const [name, { abi, bytecode }] of Object.entries(built))
  writeFileSync(join(out, name + ".json"), JSON.stringify({ abi, bytecode }));

function match(name, at, want, got) {
  console.log(name, at);
  console.log("  pinned code hash  ", want);
  console.log("  compiled code hash", got);
  assert.equal(got, want, "This source does not match the code the wallet pins");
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
  code: Buffer.from(built.MLDSA65Account.bytecode.slice(2), "hex"),
  to: createAddressFromString(at),
  gasLimit: 30000000n,
});
assert(!run.exceptionError, String(run.exceptionError?.error));
match("MLDSA65Account", at, want, keccak256(run.returnValue));

// Statement has one possible address, because the address follows from its code.
assert(built.Statement.fixed);
assert.equal(getCreate2Address(DEPLOYER, SALT, keccak256(built.Statement.bytecode)), STATEMENT);
match("Statement", STATEMENT, STATEMENT_HASH, keccak256(built.Statement.runtime));
console.log("This source matches the code the wallet pins.");
