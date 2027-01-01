# Nym routing report

Blot 0.17.0, measured on 31 December 2026 from one Windows 10 computer in Vietnam. Part 5 describes 0.18.4 and was measured on 1 January 2027. The probes in parts 2 to 4 used public requests only. Part 5 only reads the public demo wallet. Part 6 comes from real payments between throwaway test wallets.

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

**Dead tunnels.** One of the 10 tunnels opened but answered nothing. In an earlier set it was 3 of 14, and it also happened in run 1 above. Version 0.17.0 replaced such a tunnel after about 22 seconds, so a cold start could take close to a minute. One of our starts took 55.8 s. Part 5 describes what 0.18.4 does.

## 5. Less waiting, without less privacy

Nym's mixing and cover traffic stay on, and there is still no direct path. Version 0.18.4 only removes waiting that the wallet caused itself. Each row is the time from the click to the answer, with a new tunnel every time. Old and new ran at the same time on the same computer.

| From a cold start | 0.18.3, median (range) | 0.18.4, median (range) |
|---|---:|---:|
| Show the private balance | 39.5 s (33.0 to 107.3) | 27.5 s (19.6 to 36.0) |
| Prepare a private payment | 55.2 s (47.1 to 61.4) | 43.3 s (30.8 to 52.4) |
| Prepare making an amount public | 76.4 s (70.8 to 81.7) | 57.7 s (45.9 to 68.6) |
| Check the account | 26.1 s (22.4 to 35.7) | 19.0 s (15.9 to 21.9) |

Each version made 41 attempts: 18, 12, 5 and 6. With 0.18.3, three gave no answer within 110 s. With 0.18.4 one failed, because a service refused the exit of that tunnel. The rule for refused exits below was added after that, and the 21 attempts since then all gave an answer.

With the tunnel already open, 0.18.4 shows the balance in 11.7 s (11.1 to 17.7) and prepares a payment in 19.3 s (16.5 to 20.8), four attempts each. The setting "Connect Nym on unlock" opens it early. It is off unless the person turns it on, because the entry gateway then sees a connection at every unlock.

What changed:

- **Start.** Nym's client downloads seven public directory files one after another before it opens a tunnel. The wallet now asks for the same files at the same time.
- **Order.** Inside a tunnel the client looks up one service name at a time, 2 to 3 s each. The wallet now asks the service it waits for first.
- **Fewer connections.** A new connection to a provider costs about 2 s, an answer on an open one about 1 s. Small reads to one provider now share a connection.
- **Together.** Read access and the encrypted amount are prepared while the account is being checked. The signature still waits until two providers confirm the account.
- **Uploads.** A 38 KB encrypted amount took about 4 s with 8 KB in flight and takes about 2 s with 32 KB.
- **Dead tunnels.** A new tunnel without any answer is replaced after 13 s, the next one after 25 s. A request that must not be sent twice is never cut off by this rule.
- **Refused exits.** If a service turns away the exit of this tunnel, a read moves to a new tunnel once.

What an observer can see stays almost the same. The entry gateway and the directory server see the same hosts as before. The seven directory files now arrive together, and the larger send window can make an upload burst shorter. We did not measure whether either helps someone who watches the network.

## 6. Real payments through Nym

Ten BSC Testnet transactions on 31 December 2026 and 1 January 2027. Preparation times include opening a new tunnel.

| Step | Time |
|---|---:|
| Prepare a private payment: state, permit, encryption, proof | 47 to 77 s |
| Send and get a matching receipt from two providers | 13 to 16 s |
| Decrypt what moved, tunnel already open | 8 to 9 s |
| Show a private balance | 10 to 38 s |

**A fault we found and fixed here.** When a tunnel died, the wallet repeated its reads through a new one, but two harmless bundler reads were missing from the list of requests it may repeat. The whole preparation then failed. Preparing a conversion failed in 3 of the first 5 attempts. We traced one of them to this fault. No payment was signed or lost. After the fix 5 of 5 attempts worked, though no tunnel died during those five. A test now reproduces the fault.

## 7. What this does not prove

- Nym hides the IP address from the services. It does not hide the account: addresses, times and fees are public on the chain.
- Someone who watches both the entry gateway and the chain may link a payment by time.
- The entry gateway sees the user's IP address.
- Results come from one computer, one country and one day.

## Repeat it

```
node checks/nym.mjs 10
node checks/speed.mjs out/app 3 balance
node checks/cut.mjs
node checks/echo.mjs
```
