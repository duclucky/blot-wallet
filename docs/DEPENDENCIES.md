# Dependencies and licences

Generated from `package-lock.json` and `Cargo.lock`. Every version is pinned.

## Points to know

- Zama packages use BSD-3-Clause-Clear. It allows this test build and grants no patent rights. A commercial launch needs an agreement with Zama. `contracts/Statement.sol` is compiled with Zama's Solidity library under the same licence.
- Nym code is Apache-2.0. The desktop transport in `vendor/nym` contains earlier changes to its TCP buffers and HTTP handling, described in `vendor/licenses/THIRD-PARTY.txt`.
- `npm audit` reports 2 issues, one of them high (`tmp`). Both come from the Solidity compiler, which is used only to build and is not shipped.
- `memorystream`, also from that compiler, states no licence. It is not shipped.
- Fonts: TeX Gyre Adventor (GUST Font License) and Source Sans 3 (SIL Open Font License 1.1).
- The app includes the official Node 26.13.0 runtime (MIT and its bundled licences).

## Shipped JavaScript

| Package | Version | Licence |
|---|---|---|
| @adraffy/ens-normalize | 1.10.1 | MIT |
| @adraffy/ens-normalize | 1.11.1 | MIT |
| @fhevm/sdk | 0.14.10 | BSD-3-Clause-Clear |
| @noble/ciphers | 1.3.0 | MIT |
| @noble/curves | 2.0.1 | MIT |
| @noble/curves | 2.5.2 | MIT |
| @noble/curves | 1.9.8 | MIT |
| @noble/curves | 1.2.0 | MIT |
| @noble/curves | 1.9.1 | MIT |
| @noble/curves | 1.9.1 | MIT |
| @noble/hashes | 2.0.1 | MIT |
| @noble/hashes | 2.5.1 | MIT |
| @noble/hashes | 1.8.2 | MIT |
| @noble/hashes | 1.8.2 | MIT |
| @noble/hashes | 1.3.2 | MIT |
| @noble/hashes | 1.8.0 | MIT |
| @noble/hashes | 1.8.2 | MIT |
| @noble/hashes | 1.8.0 | MIT |
| @noble/hashes | 1.8.0 | MIT |
| @noble/post-quantum | 0.8.1 | MIT |
| @noble/post-quantum | 0.4.1 | MIT |
| @scure/base | 1.2.6 | MIT |
| @scure/bip32 | 1.7.0 | MIT |
| @scure/bip39 | 1.6.0 | MIT |
| @types/node | 22.7.5 | MIT |
| @zama-fhe/sdk | 4.0.0-alpha.28 | BSD-3-Clause-Clear |
| abitype | 1.2.3 | MIT |
| aes-js | 4.0.0-beta.5 | MIT |
| ethers | 6.16.0 | MIT |
| eventemitter3 | 5.0.1 | MIT |
| fake-indexeddb | 6.2.9 | Apache-2.0 |
| isows | 1.0.7 | MIT |
| ox | 0.16.9 | MIT |
| tslib | 2.7.0 | 0BSD |
| undici-types | 6.19.8 | MIT |
| viem | 2.58.15 | MIT |
| wasm-feature-detect | 1.8.0 | Apache-2.0 |
| ws | 8.23.4 | MIT |
| zod | 4.6.7 | MIT |

## Build-only JavaScript

| Package | Version | Licence |
|---|---|---|
| @esbuild/aix-ppc64 | 0.28.2 | MIT |
| @esbuild/android-arm | 0.28.2 | MIT |
| @esbuild/android-arm64 | 0.28.2 | MIT |
| @esbuild/android-x64 | 0.28.2 | MIT |
| @esbuild/darwin-arm64 | 0.28.2 | MIT |
| @esbuild/darwin-x64 | 0.28.2 | MIT |
| @esbuild/freebsd-arm64 | 0.28.2 | MIT |
| @esbuild/freebsd-x64 | 0.28.2 | MIT |
| @esbuild/linux-arm | 0.28.2 | MIT |
| @esbuild/linux-arm64 | 0.28.2 | MIT |
| @esbuild/linux-ia32 | 0.28.2 | MIT |
| @esbuild/linux-loong64 | 0.28.2 | MIT |
| @esbuild/linux-mips64el | 0.28.2 | MIT |
| @esbuild/linux-ppc64 | 0.28.2 | MIT |
| @esbuild/linux-riscv64 | 0.28.2 | MIT |
| @esbuild/linux-s390x | 0.28.2 | MIT |
| @esbuild/linux-x64 | 0.28.2 | MIT |
| @esbuild/netbsd-arm64 | 0.28.2 | MIT |
| @esbuild/netbsd-x64 | 0.28.2 | MIT |
| @esbuild/openbsd-arm64 | 0.28.2 | MIT |
| @esbuild/openbsd-x64 | 0.28.2 | MIT |
| @esbuild/openharmony-arm64 | 0.28.2 | MIT |
| @esbuild/sunos-x64 | 0.28.2 | MIT |
| @esbuild/win32-arm64 | 0.28.2 | MIT |
| @esbuild/win32-ia32 | 0.28.2 | MIT |
| @esbuild/win32-x64 | 0.28.2 | MIT |
| @ethereumjs/binarytree | 10.2.0 | MIT |
| @ethereumjs/common | 10.2.0 | MIT |
| @ethereumjs/evm | 10.2.0 | MPL-2.0 |
| @ethereumjs/mpt | 10.2.0 | MPL-2.0 |
| @ethereumjs/rlp | 10.2.0 | MPL-2.0 |
| @ethereumjs/statemanager | 10.2.0 | MPL-2.0 |
| @ethereumjs/util | 10.2.0 | MPL-2.0 |
| @fhevm/solidity | 0.14.9 | BSD-3-Clause-Clear |
| @js-sdsl/ordered-map | 4.4.2 | MIT |
| @openzeppelin/contracts | 5.5.0 | MIT |
| command-exists | 1.2.10 | MIT |
| commander | 8.3.0 | MIT |
| debug | 4.4.3 | MIT |
| encrypted-types | 0.0.4 | MIT |
| esbuild | 0.28.2 | MIT |
| eventemitter3 | 5.0.4 | MIT |
| follow-redirects | 1.16.3 | MIT |
| js-sha3 | 0.8.0 | MIT |
| lru-cache | 11.0.2 | ISC |
| memorystream | 0.3.1 | not stated |
| ms | 2.1.3 | MIT |
| os-tmpdir | 1.0.2 | MIT |
| semver | 5.7.3 | ISC |
| solc | 0.8.27 | MIT |
| tmp | 0.0.33 | MIT |

## Rust crates

For 64-bit Windows, including crates used only while building.

| Package | Version | Licence |
|---|---|---|
| adler2 | 2.0.1 | 0BSD OR MIT OR Apache-2.0 |
| adler32furious | 0.1.2 | MIT OR Apache-2.0 |
| aead | 0.5.2 | MIT OR Apache-2.0 |
| argon2 | 0.5.3 | MIT OR Apache-2.0 |
| arrayvec | 0.7.9 | MIT OR Apache-2.0 |
| autocfg | 1.5.2 | Apache-2.0 OR MIT |
| base16ct | 0.2.0 | Apache-2.0 OR MIT |
| base64ct | 1.8.3 | Apache-2.0 OR MIT |
| bip39 | 2.2.2 | CC0-1.0 |
| bitcoin_hashes | 0.14.101 | CC0-1.0 |
| bitflags | 1.3.2 | MIT/Apache-2.0 |
| blake2 | 0.10.6 | MIT OR Apache-2.0 |
| block-buffer | 0.10.4 | MIT OR Apache-2.0 |
| block-buffer | 0.12.3 | MIT OR Apache-2.0 |
| cfg-if | 1.0.5 | MIT OR Apache-2.0 |
| chacha20 | 0.9.1 | Apache-2.0 OR MIT |
| chacha20poly1305 | 0.10.1 | Apache-2.0 OR MIT |
| cipher | 0.4.4 | MIT OR Apache-2.0 |
| cmov | 0.5.4 | Apache-2.0 OR MIT |
| const-oid | 0.10.3 | Apache-2.0 OR MIT |
| const-oid | 0.9.6 | Apache-2.0 OR MIT |
| cpufeatures | 0.2.17 | MIT OR Apache-2.0 |
| cpufeatures | 0.3.2 | MIT OR Apache-2.0 |
| crc32fast | 1.5.6 | MIT OR Apache-2.0 |
| crypto-bigint | 0.5.5 | Apache-2.0 OR MIT |
| crypto-common | 0.1.7 | MIT OR Apache-2.0 |
| crypto-common | 0.2.2 | MIT OR Apache-2.0 |
| ctutils | 0.4.9 | Apache-2.0 OR MIT |
| der | 0.8.3 | Apache-2.0 OR MIT |
| der | 0.7.10 | Apache-2.0 OR MIT |
| digest | 0.10.7 | MIT OR Apache-2.0 |
| digest | 0.11.3 | MIT OR Apache-2.0 |
| elliptic-curve | 0.13.8 | Apache-2.0 OR MIT |
| fdeflate | 0.3.7 | MIT OR Apache-2.0 |
| ff | 0.13.1 | MIT/Apache-2.0 |
| flate2 | 1.2.0 | MIT OR Apache-2.0 |
| generic-array | 0.14.7 | MIT |
| getrandom | 0.2.17 | MIT OR Apache-2.0 |
| getrandom | 0.3.4 | MIT OR Apache-2.0 |
| getrandom | 0.4.4 | MIT OR Apache-2.0 |
| group | 0.13.0 | MIT/Apache-2.0 |
| hex | 0.4.3 | MIT OR Apache-2.0 |
| hex-conservative | 0.2.3 | CC0-1.0 |
| hybrid-array | 0.4.16 | MIT OR Apache-2.0 |
| inout | 0.1.4 | MIT OR Apache-2.0 |
| itoa | 1.0.19 | MIT OR Apache-2.0 |
| k256 | 0.13.4 | Apache-2.0 OR MIT |
| keccak | 0.1.6 | Apache-2.0 OR MIT |
| keccak | 0.2.4 | Apache-2.0 OR MIT |
| memchr | 2.8.4 | Unlicense OR MIT |
| miniz_oxide | 0.8.9 | MIT OR Zlib OR Apache-2.0 |
| miniz_oxide | 0.9.1 | MIT OR Zlib OR Apache-2.0 |
| ml-dsa | 0.1.3 | Apache-2.0 OR MIT |
| module-lattice | 0.2.7 | Apache-2.0 OR MIT |
| num-derive | 0.4.2 | MIT OR Apache-2.0 |
| num-traits | 0.2.19 | MIT OR Apache-2.0 |
| opaque-debug | 0.3.1 | MIT OR Apache-2.0 |
| password-hash | 0.5.0 | MIT OR Apache-2.0 |
| pkcs8 | 0.11.0 | Apache-2.0 OR MIT |
| png | 0.17.16 | MIT OR Apache-2.0 |
| poly1305 | 0.8.0 | Apache-2.0 OR MIT |
| proc-macro2 | 1.0.113 | MIT OR Apache-2.0 |
| qrcodegen | 1.8.0 | MIT |
| quircs | 0.10.3 | MIT |
| quote | 1.0.47 | MIT OR Apache-2.0 |
| rand_core | 0.6.4 | MIT OR Apache-2.0 |
| rand_core | 0.10.1 | MIT OR Apache-2.0 |
| sec1 | 0.7.3 | Apache-2.0 OR MIT |
| serde | 1.0.230 | MIT OR Apache-2.0 |
| serde_core | 1.0.230 | MIT OR Apache-2.0 |
| serde_derive | 1.0.230 | MIT OR Apache-2.0 |
| serde_json | 1.0.157 | MIT OR Apache-2.0 |
| sha3 | 0.10.9 | MIT OR Apache-2.0 |
| shake | 0.1.0 | MIT OR Apache-2.0 |
| signature | 3.0.0 | Apache-2.0 OR MIT |
| simd-adler32 | 0.3.10 | MIT |
| sirocco | 0.4.3 | MIT OR Apache-2.0 |
| spki | 0.8.1 | Apache-2.0 OR MIT |
| sponge-cursor | 0.1.0 | MIT OR Apache-2.0 |
| subtle | 2.6.1 | BSD-3-Clause |
| syn | 2.0.119 | MIT OR Apache-2.0 |
| syn | 3.0.12 | MIT OR Apache-2.0 |
| thiserror | 2.0.27 | MIT OR Apache-2.0 |
| thiserror-impl | 2.0.27 | MIT OR Apache-2.0 |
| typenum | 1.20.1 | MIT OR Apache-2.0 |
| unicode-ident | 1.0.27 | (MIT OR Apache-2.0) AND Unicode-3.0 |
| universal-hash | 0.5.1 | MIT OR Apache-2.0 |
| version_check | 0.9.5 | MIT/Apache-2.0 |
| zeroize | 1.9.2 | Apache-2.0 OR MIT |
| zeroize_derive | 1.5.0 | Apache-2.0 OR MIT |
| zlib-rs | 0.6.10 | Zlib |
| zmij | 1.0.23 | MIT |
