# Security and privacy

## Who can see what

| Party | Sees | Does not see |
|---|---|---|
| Anyone on the chain | Both addresses, the time, the fee, that a private payment happened, and amounts converted in or out | The amount of a private payment, private balances |
| The recipient | The amount received | The sender's balance |
| Someone with a proof link | The payments it covers, with both addresses, and the one answer | Other payments, the balance. For a total or a minimum, also each amount. |
| BSC providers | The account being read, a mixnet exit address | The user's IP address, private amounts |
| Bundler | The signed payment, a mixnet exit address | The user's IP address, the amount |
| Zama relayer | The account, the requested values, the permit, a mixnet exit address | The user's IP address |
| Zama key holders | Enough of them acting together could decrypt | |
| Nym entry gateway | The user's IP address | The service being contacted and the content |

A proof is itself public: anyone sees that the account made one, which payments it covers, the minimum, and the fee. The answer is not public.

Small groups of users, a recent conversion or matching times can still reveal a payment. Blot does not claim anonymity. Someone who watches both the entry gateway and the chain may link the two by time.

## What we protect against

| Threat | Protection | What remains |
|---|---|---|
| A stolen wallet file | Argon2id and XChaCha20-Poly1305 under a password of at least 12 characters | A weak password |
| One lying provider | Two providers must agree before signing and before a receipt counts | Two providers lying together |
| A changed recipient | Rust rebuilds the operation. The person types the last four characters. | Malware that changes the screen |
| Paying twice after a lost answer | One nonce, an identical resend, cancellation on the same nonce | None known |
| A payment that fails on the chain | Stored as failed, and the wallet stays usable | The network fee is spent |
| A proof link that claims something false | The page reads the payments and the proof from two providers and compares them with the link | The link does not show who owns the account. People can pay themselves. |
| Unplanned network use | Only one process may open connections, to listed hosts, through Nym | Native code inside that process is trusted |
| Changed or added program files | The core checks every file and refuses unknown ones | A program running as the same Windows user |
| A future quantum computer forging the account's signature | ML-DSA-65 is the only accepted signature | Nym, TLS and Zama have their own assumptions. BNB Chain's validators still use older signatures. |

## Trust that remains

- **The JavaScript worker encrypts the amount.** Rust cannot confirm that the ciphertext holds the number on the screen, or which key a permit names. A compromised worker could pay the right person the wrong amount, or obtain one day of read access. Use "Decrypt and verify" after a payment.
- The computer itself. Malware running as the same user can read or change what the wallet does.
- Zama's protocol and key holders, Nym, BSC and Pimlico's bundler.

## Limits of proof links

- Whoever has the link can read the answer. Access cannot be taken back.
- The owner picks the payments. A total says nothing about payments that were left out.
- Several proofs over overlapping payments can narrow an amount down. A total of A and B, and a total of A, B and C, together show C.
- The reader key uses today's elliptic-curve signature. If that is broken, the answer of that one link is exposed. Funds are not at risk, because this key controls nothing.
- The page is served by an ordinary website, which must be trusted to serve the real page.

## Known limits

- Testnet only. No independent audit. The installer is unsigned.
- A read permit stays valid for its day even after the wallet locks.
- The recovery words restore the key and funds. They do not restore contacts or local history.
- The recovery words disappear after 60 seconds and are hidden from screen capture and accessibility tools. This is a precaution against accidents, not against malware. Before version 0.18.2, a screen recording could catch the words for one or two frames.

## Reporting a problem

On GitHub, open the **Security** tab and choose **Report a vulnerability**. The report stays private. Do not include recovery words, a wallet file or a full address.
