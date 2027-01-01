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

## One proof link

A proof link shows one fact about one to ten payments to whoever holds the link. The person picks payments that all came in or all went out.

| Kind | What the reader learns | On the chain |
|---|---|---|
| One amount | The amount of one payment | `ACL.allow(amount, reader)` |
| A total | The sum, as one number | `Statement.total(amounts, reader)` |
| At least | Yes or no | `Statement.atLeast(amounts, minimum, reader)` |

1. The core derives a reader key from the wallet key and the exact statement: kind, minimum and payments. The same statement always gives the same link. The engine receives only the reader's address.
2. The engine checks every payment with two providers, decrypts the amounts for the review, and simulates the operation.
3. The core rebuilds the batch from the payments, kind, minimum and reader address, and signs only that. For a total or a minimum the batch gives `Statement` access for this one transaction. The token keeps every amount.
4. After the receipt, the core puts the reader key, the payments and the proof transaction into the part of the link after `#`. Browsers do not send that part to a website.
5. The page reads the payments and the proof from two providers through Nym, compares them with the link, and only then decrypts with the reader key.

`Statement` holds no funds, has no owner and stores nothing. It adds encrypted amounts, compares the sum with a public minimum, and gives access to the result to the reader. Payments must be in rising order, so none can count twice. Its address follows from its code through the public CREATE2 deployer, and the engine refuses to use it unless the code hash matches.

## Components

| Component | Source | Notes |
|---|---|---|
| Interface | `desktop/*.cs` | .NET Framework 4.8, part of Windows. Passwords clear when the window loses focus. |
| Core | `core/src` | Vault: Argon2id and XChaCha20-Poly1305. Keys: ML-DSA-65. Locks after five minutes. |
| Engine | `net/engine.mjs`, `net/network.mjs` | ethers, viem, `@zama-fhe/sdk` 4.0.0-alpha.28 |
| Gateway | `net/gateway.mjs`, `net/policy.mjs` | Allows named hosts, methods and argument shapes only |
| Proof links | `net/prove.mjs`, `core/src/proof.rs` | The plan and its receipt check. The reader key and the link exist only in the core. |
| Recovery | `net/recovery.mjs`, `net/locate.mjs` | Finds a lost operation by its hash. Cancels by nonce. |
| History | `net/inbox.mjs`, `net/snapshot.mjs` | Public transfer events, checked by two providers. After a long break the newest blocks come first, then the gap behind them. Stored with Windows DPAPI. |

## Contracts on BSC Testnet

| Contract | Address |
|---|---|
| Account factory, `DirectFactory` | `0x58976edAe66B251557E9537F4C915f4afaCbA54c` |
| Account code, `MLDSA65Account` | `0x61309e0650427CE2e2085f5C52Bf7BbeaF2AB582` |
| EntryPoint 0.8 | `0x4337084D9E255Ff0702461CF8895CE9E3b5Ff108` |
| Proofs, `Statement` | `0x3C5543eBCb5F0A5fC2D209d8D386c1fdCA108E91`, not deployed yet |
| cUSDCMock, Zama's confidential token | `0xbD875FBC6048461f703691793049Da082CeF9e78` |
| USDCMock, the public token | `0xF468c93b4F9c5Fc72698d0674B7C5c61ceD124DC` |

- **Account.** An OpenZeppelin ERC-4337 account whose only validation path is the ML-DSA-65 precompile. The hash of the 1,952-byte public key is part of the clone's code and cannot change. It also supports ERC-7821 batches and ERC-7739 signatures, which Zama permits need. It has no owner, admin, upgrade path or older signature scheme.
- **Factory.** Creates an account at an address derived from the key hash. It holds no funds and has no admin. Anyone may create an account for a key; only the key can use it.
- **Precompile `0x71`.** Input is public key, 32-byte message and signature, packed. Output is 1 when valid. It went live on BSC Testnet with the Hooke upgrade in December 2026. BNB Chain plans mainnet for January 2027.

`node contracts/compile.mjs` compiles all three and checks the account and `Statement` against the pinned code hashes. `contracts/statement.test.mjs` runs `Statement` in a local EVM. None has had an independent audit.

## Names kept from Quantum Wallet

The file format `QW97ML01`, the `.qwallet` extension, the data folder `QuantumWallet97` and the prefix inside payment QR codes did not change. Existing wallets, backups and codes keep working.
