import { tag, RPC } from "./policy.mjs";
export function replayable(kind) {
  if (
    ["input-proof-poll", "user-decrypt-poll","public-decrypt-poll", "keyurl", "keyBytes"].includes(
      kind,
    )
  )
    return true;
  return kind
    .replace(/^keyVerifier:/, "")
    .split("+")
    .every((k) =>
      /^eth_(chainId|call|gasPrice|getTransactionCount|getCode|getStorageAt|getBalance|getBlockByNumber|estimateGas|getBlockReceipts|getTransactionReceipt|getTransactionByHash|blockNumber|getLogs|feeHistory|maxPriorityFeePerGas|supportedEntryPoints|getUserOperationReceipt)$/.test(
        k,
      ),
    );
}
// The first tunnel tries each exit for a short time. Nothing has left it yet,
// so this holds for every action. History does the same on later tunnels.
export function fastStart(action,generation) {
  return generation === 1 || action === "scan";
}
// A first tunnel usually opens within 7 to 13 s. One that stalls is replaced
// before any request leaves it. The replacement keeps the longer budget.
export function bootTimeout(action,generation) {
  return generation === 1 ? (action === "scan" ? 18000 : 20000) : 46000;
}
// Some tunnels open and then carry nothing. A working one gives its first
// answer within 5 to 9 s. Until a tunnel has answered once, a read that is
// safe to repeat waits this long and then moves to a new tunnel. Each try is
// more patient, and the last one keeps the normal limit for a slow network.
export function silence(attempt) {
  return [13000,25000][attempt] ?? Infinity;
}
// Starts after the tunnel reports online. Signing retains the normal limit.
export function requestTimeout(q,attempt) {
  const kind=tag(q.url,q.method,q.body);
  // Bound the header-only round after the tunnel is ready. Large log and
  // receipt responses keep their full time budget on both attempts.
  if(q.action==="scan" && kind==="eth_chainId+eth_getBlockByNumber+eth_getBlockByNumber")
    return attempt ? 18000 : 12500;
  // First answers usually take 5 to 9 s after a tunnel opens.
  const normal=kind==="eth_chainId"?(attempt?32000:22000):85000;
  if(attempt || !["fees","connect"].includes(q.action) ||
     !RPC.includes(new URL(q.url).hostname) || q.body.length>8192) return normal;
  return kind.split("+").every(m=>["eth_getBalance","eth_call","eth_gasPrice","eth_chainId"].includes(m))
    ? 22000 : normal;
}
export class RoutePool {
  prepare() {
    if (!this.closed) this.current ??= this.open(++this.generation);
  }
  // Only an opted-in watcher may replace a dead idle tunnel. Disarm
  // before opening so repeated startup failures never spin on their own.
  idleLoss(generation) {
    if(this.closed || !this.armed || generation!==this.generation || !this.current)return;
    this.armed=false;
    this.drop(this.current);
    this.prepare();
  }
  constructor(open) {
    this.open = open;
    this.generation = 0;
    this.closed = false;
    this.armed = false;
    this.refused = new Set();
  }
  // Some services turn away single Nym exits. Asking again through the same
  // exit cannot help, so a read moves to a new tunnel, once for each service
  // until that service answers. History asks another provider instead.
  turnedAway(q, r, route, attempt) {
    const host = new URL(q.url).hostname;
    if (r.status === 200) this.refused.delete(host);
    if (r.status !== 403 || attempt || q.action === "scan" || !replayable(tag(q.url, q.method, q.body))) return false;
    if (route !== this.current) return true; // Already replaced for this reason.
    if (route.fixed || this.refused.has(host)) return false;
    this.refused.add(host);
    return true;
  }
  drop(route) {
    if (route && route === this.current) {
      this.current = null;
      route.close();
    }
  }
  close() {
    this.closed = true;
    this.drop(this.current);
  }
  async run(q) {
    const kind = tag(q.url, q.method, q.body);
    if (q.headers.authorization || q.headers.cookie)
      throw Error("denied");
    for (let attempt = 0; ; attempt++) {
      if (this.closed) throw Error("closed");
      const route = (this.current ??= this.open(++this.generation));
      try {
        const r = await route.request(q,attempt);
        // A gateway HTTP error is a response on a working tunnel. Avoid
        // destroying concurrent public reads for the other operator.
        if(q.action==="scan" && !attempt && replayable(kind) &&
           [502,503,504].includes(r.status) && this.current===route) continue;
        if (!r.status || [502, 503, 504].includes(r.status))
          throw Error("unavailable");
        if (this.turnedAway(q, r, route, attempt)) throw Error("refused");
        return r;
      } catch {
        this.drop(route);
        // One new tunnel after a failure, two when the tunnel never answered.
        if (attempt >= (route.silent ? 2 : 1) || !replayable(kind)) throw Error("network");
      }
    }
  }
}
