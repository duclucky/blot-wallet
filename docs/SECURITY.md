# Security and privacy

## Who can see what

| Party | Sees | Does not see |
|---|---|---|
| Anyone on the chain | Both addresses, the time, the fee, that a private payment happened, and amounts converted in or out | The amount of a private payment, private balances |
| The recipient | The amount received | The sender's balance |
| BSC providers | The account being read, a mixnet exit address | The user's IP address, private amounts |
| Bundler | The signed payment, a mixnet exit address | The user's IP address, the amount |
| Zama relayer | The account, the requested values, the permit, a mixnet exit address | The user's IP address |
| Zama key holders | Enough of them acting together could decrypt | |
| Nym entry gateway | The user's IP address | The service being contacted and the content |

Small groups of users, a recent conversion or matching times can still reveal a payment. Blot does not claim anonymity. Someone who watches both the entry gateway and the chain may link the two by time.

## What we protect against

| Threat | Protection | What remains |
|---|---|---|
| A stolen wallet file | Argon2id and XChaCha20-Poly1305 under a password of at least 12 characters | A weak password |
| One lying provider | Two providers must agree before signing and before a receipt counts | Two providers lying together |
| A changed recipient | Rust rebuilds the operation. The person types the last four characters. | Malware that changes the screen |
| Paying twice after a lost answer | One nonce, an identical resend, cancellation on the same nonce | None known |
| A payment that fails on the chain | Stored as failed, and the wallet stays usable | The network fee is spent |
| Unplanned network use | Only one process may open connections, to listed hosts, through Nym | Native code inside that process is trusted |
| Changed or added program files | The core checks every file and refuses unknown ones | A program running as the same Windows user |
| A future quantum computer forging the account's signature | ML-DSA-65 is the only accepted signature | Nym, TLS and Zama have their own assumptions. BNB Chain's validators still use older signatures. |

## Trust that remains

- **The JavaScript worker encrypts the amount.** Rust cannot confirm that the ciphertext holds the number on the screen, or which key a permit names. A compromised worker could pay the right person the wrong amount, or obtain one day of read access. Use "Decrypt and verify" after a payment.
- The computer itself. Malware running as the same user can read or change what the wallet does.
- Zama's protocol and key holders, Nym, BSC and Pimlico's bundler.

## Known limits

- Testnet only. No independent audit. The installer is unsigned.
- A read permit stays valid for its day even after the wallet locks.
- The recovery words restore the key and funds. They do not restore contacts or local history.
- The recovery words disappear after 60 seconds and are hidden from screen capture and accessibility tools. This is a precaution against accidents, not against malware.

## Reporting a problem

On GitHub, open the **Security** tab and choose **Report a vulnerability**. The report stays private. Do not include recovery words, a wallet file or a full address.
