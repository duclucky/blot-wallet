import { RPC, relayer } from "./policy.mjs";
// Same three built-in DNS-over-HTTPS services, inside Nym only.
export const endpoints = ["1.1.1.1","8.8.8.8","9.9.9.9"].map(ip=>"https://"+ip+"/dns-query");
// The Nym client looks up one name at a time, 2 to 3 s each, in the order of the
// requests. The connections that follow can run together. So on a new tunnel the
// requests an action starts with go out in the order it waits for their answers.
// All names are fixed public services, and every lookup stays inside Nym.
export const verifier = "ethereum-sepolia-rpc.publicnode.com"; // Zama's public key check
const order = Object.freeze({
  // Showing a balance: the account on two providers, then the decryption.
  read: [RPC[1], RPC[0], relayer],
  // Preparing an encrypted amount also checks Zama's public key, which takes
  // longer than the second answer about the account.
  prove: [RPC[1], verifier, relayer, RPC[0]],
});
export function purpose({action, kind} = {}) {
  if (action === "review" || (action === "assetReview" && kind === "unshield")) return "prove";
  return ["balance","detail","verify","prepareRead","proveReview"].includes(action) ? "read" : "";
}
// Another connection to the same provider takes about 2 s to open, an answer on
// an open one about 1 s. So its small reads follow each other on one connection.
// A read that is not answered in time does not hold up the next one.
export function lanes(limit = 15000) {
  const last = new Map();
  return (host, work) => {
    if (!RPC.includes(host)) return work();
    const before = last.get(host);
    let timer;
    const run = before
      ? Promise.race([before, new Promise(done => {timer = setTimeout(done, limit);})]).then(() => {clearTimeout(timer); return work();})
      : work();
    const end = run.then(() => {}, () => {}).then(() => {if (last.get(host) === end) last.delete(host);});
    last.set(host, end);
    return run;
  };
}
// The first request to a service waits for its turn, and never longer than
// `limit`: the one before it may not be needed on this tunnel.
export function turns(limit = 300) {
  const taken = new Set();
  let waiting = [];
  return async (host, use = "") => {
    const list = order[use] ?? [], ahead = list.slice(0, Math.max(0, list.indexOf(host)));
    if (!taken.has(host) && ahead.some(h => !taken.has(h))) await new Promise(done => {
      const timer = setTimeout(done, limit);
      waiting.push({ahead, go: () => {clearTimeout(timer); done();}});
    });
    taken.add(host);
    // Let this request reach the client before the next one starts.
    setTimeout(() => {
      const ready = waiting.filter(w => w.ahead.every(h => taken.has(h)));
      waiting = waiting.filter(w => !ready.includes(w));
      for (const w of ready) w.go();
    }, 5);
  };
}
