# Blot

A Windows wallet that pays on BNB Chain without publishing the amount. BSC Testnet only.

**[Try the demo in your browser](https://blot-wallet.pages.dev)**. On a computer it opens as a small desktop with a simulated wallet and a live check that decrypts a real balance through Nym. On a phone it is a page. You enter no key.

![Home screen with the balance under an ink blot](docs/home.png)

- **The amount is encrypted.** Payments use Zama's confidential token. Only the sender and the recipient can decrypt the amount.
- **Your IP address stays apart from your account.** Every wallet request leaves through the Nym mixnet. If Nym is unavailable, the wallet stops. It has no direct fallback.
- **A post-quantum key controls the account.** Payments are signed with ML-DSA-65 and checked on the chain by the precompile at `0x71`. No older key stands behind it.
- **The wallet pays its own fees** in tBNB. There is no sponsor and no second Windows wallet to fund.

**Still public:** both addresses, the time, the fee, and the amount whenever you convert into or out of the private token.

This is unaudited test software. Use test tokens only.

## Run it

| You want to | Do this |
|---|---|
| Try the simulation | Open https://blot-wallet.pages.dev |
| Install the app | Build it as shown below, then run `out/release/Blot Setup.exe`. It installs for the current user and needs no administrator rights. The installer is unsigned, so Windows will warn you. |
| Pay someone | Send at least 0.0005 tBNB to the address under Receive. Choose **Get test money** on the home screen for 100 cUSDCMock, then use Send. |

Blot was called Quantum Wallet up to 0.16. It opens the same `.qwallet` files and the same 24 words, and it keeps the old local data folder.

## Build it

You need 64-bit Windows 10 or 11, Node 26.13.0 and Rust. See [docs/BUILD.md](docs/BUILD.md).

```
npm ci
node build/build.mjs all
npm test
```

## Contracts on BSC Testnet

| Contract | Address |
|---|---|
| Account factory | [`0x58976edAe66B251557E9537F4C915f4afaCbA54c`](https://testnet.bscscan.com/address/0x58976edAe66B251557E9537F4C915f4afaCbA54c) |
| Account code | [`0x61309e0650427CE2e2085f5C52Bf7BbeaF2AB582`](https://testnet.bscscan.com/address/0x61309e0650427CE2e2085f5C52Bf7BbeaF2AB582) |
| cUSDCMock, Zama's confidential token | [`0xbD875FBC6048461f703691793049Da082CeF9e78`](https://testnet.bscscan.com/address/0xbD875FBC6048461f703691793049Da082CeF9e78) |

`node contracts/compile.mjs` compiles both contracts and checks that the account code matches the deployed one, whose hash the wallet pins.

## Layout

| Folder | Contents |
|---|---|
| `desktop/` | Windows interface (WPF, C#) and installer |
| `core/` | Key custody and signing rules (Rust) |
| `net/` | Payment engine, network rules and the Nym gateway (Node) |
| `contracts/` | Post-quantum account and its factory (Solidity) |
| `checks/` | Checks that run against the built app |
| `vendor/` | Nym transport, Zama's public parameters and licence texts |

## Documents

[Architecture and contracts](docs/ARCHITECTURE.md) · [Zama integration](docs/ZAMA.md) · [Nym routing report](docs/NYM-ROUTING-REPORT.md) · [Security and privacy](docs/SECURITY.md) · [Build](docs/BUILD.md) · [Dependencies and licences](docs/DEPENDENCIES.md)

Blot was built with AI coding assistance. Our code uses the MIT licence. Dependencies keep their own licences, and Zama's packages limit commercial use.
