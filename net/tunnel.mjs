// The only module that opens a connection. nym-transport.mjs is the pinned Nym
// client in vendor/nym. It ships next to this gateway, byte for byte.
import { setupMixTunnel, mixFetch, getMixTunnel } from "./nym-transport.mjs";
import { endpoints } from "./dns.mjs";
export async function openTunnel(firstRead = false) {
  await setupMixTunnel({
    forceTls: true,
    openReplySurbs: 32,
    dataReplySurbs: 0,
    tcpRxBufferSize: 32768,
    tcpTxBufferSize: 8192,
    dohEndpoints: [...endpoints],
    // Keep automatic exit selection and protocol negotiation in Nym.
    ...(firstRead ? { iprAttemptTimeoutMs: 3000 } : {}),
    connectTimeoutMs: 30000,
    dnsTimeoutMs: 18000,
  });
  return getMixTunnel();
}
export { mixFetch };
