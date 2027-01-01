// Compiles contracts with the settings used for the deployment.
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import solc from "solc";

const here = dirname(fileURLToPath(import.meta.url));
const require = createRequire(import.meta.url);
const read = (p) => readFileSync(p, "utf8");
const mine = { "Factory.sol": "", "PQAccount.sol": "", "Statement.sol": "", "Mocks.sol": "test" };
const path = (name) => (name in mine ? join(here, mine[name], name) : require.resolve(name));

export function compile(files) {
  const input = {
    language: "Solidity",
    sources: Object.fromEntries(files.map((name) => [name, { content: read(path(name)) }])),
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
    solc.compile(JSON.stringify(input), { import: (name) => ({ contents: read(path(name)) }) }),
  );
  for (const e of result.errors ?? [])
    if (e.severity === "error") throw Error(e.formattedMessage);
  const built = {};
  for (const file of Object.keys(result.contracts).filter((name) => name in mine))
    for (const [name, { abi, evm }] of Object.entries(result.contracts[file])) {
      if (evm.deployedBytecode.object.length / 2 > 24576) throw Error(name + " is too large");
      built[name] = {
        abi,
        bytecode: "0x" + evm.bytecode.object,
        runtime: "0x" + evm.deployedBytecode.object,
        fixed: !Object.keys(evm.deployedBytecode.immutableReferences ?? {}).length,
      };
    }
  return built;
}
