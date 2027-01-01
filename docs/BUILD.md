# Build Blot from source

## You need

- Windows 10 or 11, 64-bit. The C# compiler is part of Windows.
- Node 26.13.0 for Windows x64. The runtime is copied into the app, and the build checks its hash.
- Rust, stable, with the MSVC toolchain.
- About 3 GB of free disk space while building.

## Steps

```
npm ci
cargo fetch --manifest-path core/Cargo.toml --locked
node build/build.mjs all
```

The last command needs no network. Results go to `out/`.

| Step | Result |
|---|---|
| `check` | Checks the versions and hashes of the inputs |
| `bundle` | Bundles the engine and gateway into `out/app/bin` |
| `core` | Runs the Rust tests and builds `blot-core.exe` with the runtime's file hashes inside |
| `desktop` | Builds `Blot.exe` and draws every screen to `out/preview` with sample data |
| `package` | Builds `out/release/Blot Setup.exe` and `SHA256SUMS.txt` |

`node contracts/compile.mjs` compiles the contracts and compares the account with the deployed code hash.

Run one step with `node build/build.mjs <step>`, or everything with `Build Blot.cmd`.

## Tests

| Command | Covers | Network |
|---|---|---|
| `npm test` | Payment rules, recovery, receipts, permits, network policy, proof links and their contract | None |
| `cargo test --manifest-path core/Cargo.toml` | Vault, signing rules, runtime checks | None |
| `checks/ui.cs` | Uses the built app on a separate Windows desktop. Compile it with the command in its header. | Optional |
| `checks/installer.ps1` | Install, verify, repair, refuse changed files, remove | None |
| `checks/history.ps1` | How new blocks join the packaged history, and that no gap is hidden | None |
| `node checks/core.mjs out/app --live` | The core with a throwaway wallet | Reads through Nym |
| `node checks/nym.mjs 10` | Tunnel set-up, latency and direct connections | Public requests |
| `node checks/speed.mjs out/app 3 balance` | How long a balance, a payment review or a status takes from a cold start. Uses the public demo wallet and sends nothing. | Reads through Nym |
| `node checks/cut.mjs` | Network loss without a direct fallback | Public requests |
| `node checks/echo.mjs` | The address a server sees, directly and through Nym | Public requests |
| `node checks/fund.mjs` | The test money step, simulated on live testnet state | Public requests |
| `node checks/precompile.mjs` | The ML-DSA-65 precompile on BSC Testnet | Public requests |

None of these send a transaction.

## Reproducibility

The bundles and the contracts are the same on every build. `Blot.exe`, the installer and the Rust binary carry timestamps or paths from the compilers, so their hashes differ between computers. Compare `FILES.sha256` inside the installer for everything else.
