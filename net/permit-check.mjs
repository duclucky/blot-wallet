import { AsyncLocalStorage } from "node:async_hooks";
import { isDeepStrictEqual } from "node:util";

const current = new AsyncLocalStorage();
const magic = "0x1626ba7e" + "00".repeat(28);

// Only the pinned immutable ML-DSA clone is eligible. Its ERC-1271 result
// depends on the clone's appended owner, digest and signature. Never share a
// validation across unrelated operations, providers or concurrent SDK users.
// A prepared verification has two explicit steps, in the same engine only.
export function permitSession() {
  let prepared, timer;
  return function begin({action, address, publicKey, hash}) {
    const prior = prepared;
    prepared = undefined;
    clearTimeout(timer);
    const match = action === "verify" && hash && prior?.hash === hash &&
      address === prior.address && publicKey === prior.publicKey;
    return (work, mark) => withPermitCheck(address, work, mark,
      match ? prior.checked : undefined, checked => {
        if (action !== "prepareRead" || !hash || !checked) return;
        prepared = {address, publicKey, hash, checked};
        timer = setTimeout(() => { prepared = undefined; }, 10000);
        timer.unref();
      });
  };
}

export async function withPermitCheck(address, task, mark = () => {}, seed, finish) {
  const scope = { address: address.toLowerCase(), active: true, mark, chains: new Map(), checked:seed, seeded:!!seed };
  try {
    const result = await current.run(scope, task);
    finish?.(scope.checked);
    return result;
  } finally {
    scope.active = false;
    scope.checked = undefined;
    scope.chains.clear();
  }
}

export async function readWithPermitCheck(rpc, request, now = () => performance.now()) {
  const scope = current.getStore();
  const args = request?.params;
  const call = args?.[0];
  // The SDK asks this same service for its chain before each of its steps.
  // One live answer serves one operation. It never carries over to the next.
  if (scope?.active && request.method === "eth_chainId") {
    const known = scope.chains.get(rpc);
    if (known && now() - known.at < 20000) return known.answer;
    // Until it is answered it counts as new, however long a cold start takes.
    const entry = { answer: rpc(request), at: Infinity };
    scope.chains.set(rpc, entry);
    try {
      const id = await entry.answer;
      entry.at = now();
      return id;
    } catch (error) {
      if (scope.chains.get(rpc) === entry) scope.chains.delete(rpc);
      throw error;
    }
  }
  if (!scope?.active || request.method !== "eth_call" || !Array.isArray(args) ||
      args.length !== 2 || args[1] !== "latest" ||
      typeof call?.to !== "string" || call.to.toLowerCase() !== scope.address ||
      typeof call.data !== "string" || !call.data.startsWith("0x1626ba7e") ||
      Object.keys(call).some(k => !["to","gas","data"].includes(k)))
    return rpc(request);

  const prior = scope.checked;
  if (prior && prior.rpc === rpc && now() - prior.at < 10000 &&
      isDeepStrictEqual(prior.args, args)) {
    if (scope.seeded) {
      scope.mark("prepared-permit-check");
      scope.seeded = false;
    } else scope.mark("same-permit-check");
    return prior.result;
  }
  scope.checked = undefined;
  scope.seeded = false;
  const snapshot = structuredClone(args);
  const result = await rpc(request);
  if (result === magic && scope.active) {
    scope.checked = { rpc, args: snapshot, result, at: now() };
    scope.mark("live-permit-check");
  }
  return result;
}
