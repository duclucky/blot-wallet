# Zama integration

Blot uses the Zama Protocol on BSC Testnet for balances and payment amounts. It uses Zama's own confidential token, cUSDCMock, and no token contract of our own for normal payments. One small contract of ours computes on the encrypted amounts for proof links.

| Step | What happens |
|---|---|
| Get test money | `mint`, `approve` and `wrap` in one operation give the wallet 100 private test dollars. USDCMock lets anyone create it. The amount is fixed in the engine and in the Rust core. |
| Make private | `wrap` turns USDCMock into cUSDCMock, one for one. The amount is public. |
| Pay | The SDK encrypts the amount for the account and token. `confidentialTransfer(address, bytes32, bytes)` moves it. The chain stores ciphertext handles. |
| Read | The account signs a one-day Permit V2 with ML-DSA-65. The relayer and key holders return the value encrypted to a key that exists only in memory. |
| Prove a total | `Statement.total` adds up to ten encrypted amounts as `euint128`, so the sum cannot overflow. The reader gets access to the sum only. |
| Prove a minimum | `Statement.atLeast` compares the encrypted sum with a public minimum. The reader gets access to one encrypted yes or no. |
| Make public | The wallet asks for an unwrap, waits for the public decryption proof and collects the payout. The amount is public. |

## A post-quantum account as the permit signer

Zama's permit check calls ERC-1271 when the signer is a contract. Blot's account answers that call through the ML-DSA-65 precompile, so one key covers both payments and permits. The SDK documentation does not describe this combination. We confirmed it on BSC Testnet, in the app and in the browser.

The permit covers one account and one token, for one day, and names no delegate. The wallet checks each of those fields before signing. It reads through the permit only when the person asks to see a balance or payment.

## Access for one fact

The amounts stay in the token. The wallet gives `Statement` access with `allowTransient`, which ends with the transaction. The contract takes each amount through `FHE.fromExternal`, which refuses a value the calling account may not use. It then allows the result to itself and to the reader. Access to a result cannot be withdrawn, and the wallet says so before the person signs.

The reader is an ordinary key made for one statement. It never holds funds. It can sign one kind of message: a one-day permit for that result.

`Statement` has been on BSC Testnet since 1 January 2027. Its code matches the hash the wallet pins. It is tested in a local EVM with stand-ins for Zama's executor and access list, and on the testnet with one total and one minimum over three real payments. The reader's page opened both.

## What the wallet checks

- Two BSC providers must return the same ciphertext handle before the wallet asks to decrypt it.
- After a payment, "Decrypt and verify" reads the handle in the transfer event. A confidential transfer without enough balance moves zero instead of failing. The wallet says so in plain words.
- The public encryption parameters are shipped with the app and checked by hash. They are fetched through Nym only if they change.

## Limits

- The SDK is an alpha version (4.0.0-alpha.28).
- Encryption runs in JavaScript. The Rust core checks the recipient, token, nonce and fee, but it cannot check the encrypted amount. See [SECURITY.md](SECURITY.md).
- An older self-made test token, qUSDCMock, is still readable for people who used it. New users do not see it.
- Zama's packages use the BSD-3-Clause-Clear licence, which grants no patent rights. A commercial launch needs an agreement with Zama.
