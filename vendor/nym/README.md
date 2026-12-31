# Nym transport

`nym-transport.mjs` is the client half of the gateway file shipped in Quantum
Wallet 0.15.1 (sha256 `a4a35b4f…e59b`): fake-indexeddb, the generated smolmix
bindings, `mix-tunnel` and `@nymproject/mix-fetch` 2.0.0. The code between the
banner and the wallet's own policy is copied without edits. The only added line
is the final `export`. `smolmix_wasm_bg.wasm`
is the shipped file with one edit: a Windows user name of three letters inside 44
debug paths was replaced. No code changed.

The wallet's own gateway code is no longer frozen inside the vendored file. It
is `net/gateway.mjs`, `net/tunnel.mjs`, `net/policy.mjs`, `net/dns.mjs` and
`net/wire.mjs`, and `build/build.mjs bundle` rebuilds it every time.
