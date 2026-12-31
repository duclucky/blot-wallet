# Architecture

```
 Blot.exe            the window. Holds no key.
    | private pipe, JSON lines
 blot-core.exe       opens the wallet file, checks and signs. No network.
    | private pipe
 host.mjs            starts the two workers and applies time limits. No network.
    |-- engine.mjs   builds payments, talks to the Zama SDK. No network.
    '-- gateway.mjs  the only process allowed to open a connection
           |
        Nym mixnet --> BSC RPC, Zama relayer, bundler, history providers
```

Node's permission model enforces the network column. Only `gateway.mjs` starts with `--allow-net`. The core checks the hash of every runtime file before it starts Node and refuses a folder with files it does not know.

## One payment

1. The engine reads the account, nonce, fees and balance. Two providers must agree on every value that will be signed.
2. The Zama SDK encrypts the amount for this account and token. The relayer returns a proof of the input.
3. The engine sends the core a proposal. The core rebuilds the ERC-4337 operation itself from the recipient, token, nonce and fee limit the person saw, and signs only that.
4. The person types the last four characters of the address and the wallet password. The review expires after three minutes.
5. The encrypted local journal records the operation before anything leaves the computer. The gateway sends it to the bundler through Nym.
6. Two providers must return the same receipt. The wallet then offers to decrypt what moved.

If the answer is lost, the wallet sends the identical operation again or cancels it with the same nonce. One nonce can execute once, so neither action can pay twice.

## Components

| Component | Source | Notes |
|---|---|---|
| Interface | `desktop/*.cs` | .NET Framework 4.8, part of Windows. Passwords clear when the window loses focus. |
| Core | `core/src` | Vault: Argon2id and XChaCha20-Poly1305. Keys: ML-DSA-65. Locks after five minutes. |
| Engine | `net/engine.mjs`, `net/network.mjs` | ethers, viem, `@zama-fhe/sdk` 4.0.0-alpha.28 |
| Gateway | `net/gateway.mjs`, `net/policy.mjs` | Allows named hosts, methods and argument shapes only |
| Recovery | `net/recovery.mjs`, `net/locate.mjs` | Finds a lost operation by its hash. Cancels by nonce. |
| History | `net/inbox.mjs`, `net/snapshot.mjs` | Public transfer events, checked by two providers. Stored with Windows DPAPI. |

## Contracts on BSC Testnet

| Contract | Address |
|---|---|
| Account factory, `DirectFactory` | `0x58976edAe66B251557E9537F4C915f4afaCbA54c` |
| Account code, `MLDSA65Account` | `0x61309e0650427CE2e2085f5C52Bf7BbeaF2AB582` |
| EntryPoint 0.8 | `0x4337084D9E255Ff0702461CF8895CE9E3b5Ff108` |
| cUSDCMock, Zama's confidential token | `0xbD875FBC6048461f703691793049Da082CeF9e78` |
| USDCMock, the public token | `0xF468c93b4F9c5Fc72698d0674B7C5c61ceD124DC` |

- **Account.** An OpenZeppelin ERC-4337 account whose only validation path is the ML-DSA-65 precompile. The hash of the 1,952-byte public key is part of the clone's code and cannot change. It also supports ERC-7821 batches and ERC-7739 signatures, which Zama permits need. It has no owner, admin, upgrade path or older signature scheme.
- **Factory.** Creates an account at an address derived from the key hash. It holds no funds and has no admin. Anyone may create an account for a key; only the key can use it.
- **Precompile `0x71`.** Input is public key, 32-byte message and signature, packed. Output is 1 when valid. It went live on BSC Testnet with the Hooke upgrade in December 2026. BNB Chain plans mainnet for January 2027.

`node contracts/compile.mjs` compiles both and checks the account against the deployed code hash. They have unit coverage through the wallet's tests, and no independent audit.

## Names kept from Quantum Wallet

The file format `QW97ML01`, the `.qwallet` extension, the data folder `QuantumWallet97` and the prefix inside payment QR codes did not change. Existing wallets, backups and codes keep working.
