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
// Only the first user-initiated read tunnel uses the short IPR budget.
// History also uses the same short IPR attempts on replacement tunnels.
export function fastStart(action,generation) {
  return generation === 1 && ["connect","fees","review","scan"].includes(action);
}
export function bootTimeout(action,generation) {
  // A stalled first tunnel may be replaced before any request leaves it.
  // Leave the original budget to the replacement and to all other actions.
  if(action==="scan" && generation===1)return 18000;
  return fastStart(action,generation) ? 25000 : 46000;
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
        return r;
      } catch {
        this.drop(route);
        if (attempt || !replayable(kind)) throw Error("network");
      }
    }
  }
}
