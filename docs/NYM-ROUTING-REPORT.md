# Nym routing report

Blot 0.17.0, measured on 31 December 2026 from one Windows 10 computer in Vietnam. The probes in parts 2 to 4 used public requests only. Part 5 comes from real payments between throwaway test wallets.

**Result:** every request to a named service went through the Nym mixnet. We recorded no direct connection to any service. When the network was cut, the wallet failed and did not fall back.

## 1. Outbound flows

| Flow | Destination | Route |
|---|---|---|
| Account reads, fees, receipts | bsc-testnet.bnbchain.org, bsc-testnet.rpc.sentio.xyz | Mixnet |
| Payment submission | public.pimlico.io | Mixnet |
| Encryption and decryption requests | relayer.testnet.zama.org | Mixnet |
| Zama contract check on Sepolia | ethereum-sepolia-rpc.publicnode.com | Mixnet |
| Public encryption parameters | Zama storage on Amazon S3 | Mixnet, only when the shipped copy is out of date |
| Payment history | bsc-testnet-rpc.publicnode.com, bsc-prebsc-dataseed.bnbchain.org, bnb-testnet.api.onfinality.io, chapel.rpc.pinax.network | Mixnet |
| Name lookup for all of the above | 1.1.1.1, 8.8.8.8, 9.9.9.9 over HTTPS | Mixnet |
| Mixnet directory | validator.nymtech.net, port 443 | Direct. Nym needs it to start. |
| Entry gateway | Chosen by Nym, port 9001 | Direct. This is the way into the mixnet. |
| Name lookup for the two rows above | The computer's DNS server | Direct. The tunnel does not exist yet. |

The app has no analytics, crash reports, update check or remote fonts.

Only one process, `gateway.mjs`, may open connections. It accepts a fixed list of hosts, methods and argument shapes. The Rust core and the payment engine have no network permission.

**The website.** The simulation makes no requests beyond its own files. The real payment, the wallet check and the proof links send their requests through Nym from a browser worker. The site's own host still sees each visitor's IP address, as any website does.

## 2. Source IP

We asked api.ipify.org for our address directly and through the wallet's own tunnel settings.

| Run | Different address through Nym | Same exit within the session |
|---|---|---|
| 1 | No answer. The tunnel opened but timed out. | |
| 2 | Yes | Yes |
| 3 | Yes | Yes |

The addresses were compared in memory and not kept. The shipped gateway refuses this host, so the probe uses the same transport file without that rule.

## 3. Bypass check

| Check | Result | Limit |
|---|---|---|
| Sockets opened by the gateway, recorded inside Node over 10 cold starts | 0 to any service. Only the Nym directory and entry gateways. | Native code could avoid Node's record |
| Windows connection table during use and during the cut | 2 peers, none matching 22 known service addresses. One process held connections at a time. | Sampling could miss a very short connection |
| Network cut while connected | The request failed after 22.3 s. No direct attempt. The next request reconnected through Nym. | |
| Unlisted host, method or argument | Refused before the tunnel | Unit tests |

## 4. Latency

Ten rounds. Each round starts a new tunnel, then sends every request three times. Medians in milliseconds. At most two requests ran at once.

| Request | Direct | Nym, first contact | Nym, repeated |
|---|---:|---:|---:|
| BSC, BNB Chain | 92 | 6,189 | 902 |
| BSC, Sentio | 262 | 5,345 | 959 |
| Zama relayer | 267 | 6,521 | 814 |
| Pimlico bundler | 287 | 6,504 | 875 |
| History, PublicNode | 93 | 5,909 | 892 |
| History, Pinax | 300 | 5,980 | 880 |
| Sepolia, PublicNode | 103 | 5,147 | 701 |

**Tunnel setup:** median 11.0 s, range 8.7 to 11.4 s, 10 of 10 opened.

**Dead tunnels.** One of the 10 tunnels opened but answered nothing. In an earlier set it was 3 of 14, and it also happened in run 1 above. The wallet replaces such a tunnel after about 22 seconds, so a cold start can take close to a minute. One of our starts took 55.8 s. A first `eth_chainId` read now gives up after 22 s instead of 32 s.

**What we did about latency.** The wallet keeps one tunnel for later requests, sends independent reads together and ships Zama's large public parameters with the app.

## 5. Real payments through Nym

Ten BSC Testnet transactions on 31 December 2026 and 1 January 2027. Preparation times include opening a new tunnel.

| Step | Time |
|---|---:|
| Prepare a private payment: state, permit, encryption, proof | 47 to 77 s |
| Send and get a matching receipt from two providers | 13 to 16 s |
| Decrypt what moved, tunnel already open | 8 to 9 s |
| Show a private balance | 10 to 38 s |

**A fault we found and fixed here.** When a tunnel died, the wallet repeated its reads through a new one, but two harmless bundler reads were missing from the list of requests it may repeat. The whole preparation then failed. Preparing a conversion failed in 3 of the first 5 attempts. We traced one of them to this fault. No payment was signed or lost. After the fix 5 of 5 attempts worked, though no tunnel died during those five. A test now reproduces the fault.

## 6. What this does not prove

- Nym hides the IP address from the services. It does not hide the account: addresses, times and fees are public on the chain.
- Someone who watches both the entry gateway and the chain may link a payment by time.
- The entry gateway sees the user's IP address.
- Results come from one computer, one country and one day.

## Repeat it

```
node checks/nym.mjs 10
node checks/cut.mjs
node checks/echo.mjs
```
