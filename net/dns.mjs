import { RPC, relayer } from "./policy.mjs";
// Same three built-in DNS-over-HTTPS services, inside Nym only.
export const endpoints = ["1.1.1.1","8.8.8.8","9.9.9.9"].map(ip=>"https://"+ip+"/dns-query");
// Deduplicate cold lookups inside a single Nym session. Only the tunnel owns
// DNS answers and their TTLs. mixFetch remains responsible for TLS and retries.
export function resolver(tunnel) {
  const started = new Map();
  const lookup = name => {
    if (!started.has(name)) {
      const job = Promise.resolve().then(() => tunnel.mixDNS(name)).catch(() => {
        started.delete(name);
      });
      started.set(name, job);
    }
    return started.get(name);
  };
  return async (host, warm, permit = false) => {
    // The relayer will be needed for this requested decryption. Resolve only
    // its public name inside Nym while the SDK constructs the self permit.
    if (permit && RPC.includes(host)) void lookup(relayer);
    if (warm && RPC.includes(host)) {
      for (const site of [RPC[1], RPC[0]]) {
        void lookup(site);
      }
    }
    if (started.has(host)) await started.get(host);
  };
}
