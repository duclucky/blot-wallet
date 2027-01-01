// The only module that opens a connection. nym-transport.mjs is the pinned Nym
// client in vendor/nym. It ships next to this gateway, byte for byte.
import { setupMixTunnel, mixFetch, getMixTunnel } from "./nym-transport.mjs";
import { endpoints } from "./dns.mjs";
import { directory } from "./directory.mjs";
export async function openTunnel(firstRead = false) {
  globalThis.fetch = directory(globalThis.fetch);
  await setupMixTunnel({
    forceTls: true,
    openReplySurbs: 32,
    dataReplySurbs: 0,
    tcpRxBufferSize: 32768,
    // A payment uploads 11 to 38 KB. With 8 KB in flight a 38 KB upload took
    // about 4 s, with 32 KB about 2 s. Nym sends at the same steady pace.
    tcpTxBufferSize: 32768,
    dohEndpoints: [...endpoints],
    // Keep automatic exit selection and protocol negotiation in Nym.
    ...(firstRead ? { iprAttemptTimeoutMs: 3000 } : {}),
    connectTimeoutMs: 30000,
    dnsTimeoutMs: 18000,
  });
  return getMixTunnel();
}
export { mixFetch };
