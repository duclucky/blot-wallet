import { authorizePost } from "./read-barrier.mjs";
import { tag, relayer } from "./policy.mjs";
import fs from "node:fs";
import { join } from "node:path";
import { createHash } from "node:crypto";
import assert from "node:assert/strict";
export const emit = (x) => process.stdout.write(JSON.stringify(x) + "\n");
assert(
  process.permission &&
    !process.permission.has("net") &&
    !process.permission.has("child") &&
    !process.permission.has("addons"),
);
emit({ isolated: true });
const pending = new Map(),
  original = globalThis.fetch;
let seq = 0;
process.on("message", (r) => pending.get(r.id)?.(r));
process.once("disconnect", () => process.exit());
const sum = (b) => createHash("sha256").update(b).digest("hex");
import { matchParams,readPinned } from "./params.mjs";
const prefixes = typeof __PUBLIC_PREFIXES__ === "undefined" ? {} : __PUBLIC_PREFIXES__;
let selected = new Map();
const keys = new Map();
async function material(url) {
  const name = selected.get(url);
  const pinned = readPinned(name, prefixes[name], file => {
    const path = join(import.meta.dirname, "public", file);
    return fs.existsSync(path) ? fs.readFileSync(path) : null;
  });
  if (pinned) {
    emit({material:pinned.length,hits:Math.ceil(pinned.length/49152),pinned:true});
    return pinned;
  }
  // Conditional range reads use the existing public CRS cache only. SDK validation remains enabled.
  const step = 49152;
  async function fragment(start, ver) {
    const r = await route(url, {
      headers: {
        Range: "bytes=" + start + "-" + (start + step - 1),
        ...(ver ? { "If-Match": ver } : {}),
      },
    });
    const [_, a, b, n] =
      /^bytes (\d+)-(\d+)\/(\d+)$/.exec(r.headers.get("content-range")) || [];
    const etag = r.headers.get("etag");
    assert(
      r.status === 206 &&
        +a === start &&
        +n > 0 &&
        +n < 16e6 &&
        +b === Math.min(start + step, +n) - 1 &&
        etag &&
        (!ver || ver === etag),
    );
    const bytes = Buffer.from(await r.arrayBuffer());
    assert.equal(bytes.length, +b - start + 1);
    return { bytes, etag, total: +n };
  }
  const { bytes, etag, total } = await fragment(0);
  const buf = Buffer.alloc(total);
  bytes.copy(buf);
  let hits = 0,
    i = step;
  const prefix = join(import.meta.dirname, "public", "part-") + sum(url + etag);
  async function loop() {
    while (i < total) {
      const start = i;
      i += step;
      const f = prefix + "-" + start;
      if (
        fs.existsSync(f) &&
        fs.statSync(f).size === Math.min(step, total - start)
      ) {
        fs.readFileSync(f).copy(buf, start);
        hits++;
      } else {
        const r = await fragment(start, etag);
        assert.equal(r.total, total);
        r.bytes.copy(buf, start);
      }
    }
  }
  await Promise.all(Array.from({ length: 4 }, loop));
  emit({ material: total, hits });
  return buf;
}
export async function route(input, opt = {}) {
  const url = String(input.url ?? input);
  if (url.startsWith("data:")) return original(input, opt);
  const method = (opt.method || input.method || "GET").toUpperCase();
  const body =
    opt.body ??
    (typeof input.text === "function" && method === "POST"
      ? await input.text()
      : undefined);
  const headers = Object.fromEntries(new Headers(opt.headers || input.headers));
  const kind = tag(url, method, body);

  if (kind === "keyBytes" && !headers.range) {
    if (!keys.has(url))
      keys.set(
        url,
        material(url).catch((e) => {
          keys.delete(url);
          throw e;
        }),
      );
    return new Response(await keys.get(url), {
      headers: { "content-type": "application/octet-stream" },
    });
  }
  // A second connection takes longer than waiting for the one being opened.
  if (["user-decrypt","input-proof"].includes(kind)) await warming;
  if (kind === "user-decrypt") await authorizePost();
  opt.signal?.throwIfAborted();
  const send = () => deliver({ kind, url, method, body, headers });
  const { status, bytes, headers: found } = await (kind === "keyurl" ? keyList(url, send) : send());
  return new Response(Buffer.from(bytes), { status, headers: found });
}
async function deliver({ kind, url, method, body, headers }) {
  const id = ++seq,
    t = Date.now();
  emit({ request: kind, id });
  const r = await new Promise((resolve) => {
    const f = (r) => {
      pending.delete(id);
      clearTimeout(timer);
      resolve(r);
    };
    const timer = setTimeout(() => f({ failed: true }), 226000);
    pending.set(id, f);
    process.send({ id, kind, url, method, body, headers });
  });
  emit({ response: kind, id, ms: Date.now() - t, status: r.status || 0 });
  if (r.failed) throw Error("network");
  const bytes = Buffer.from(r.data, "base64");
  if (kind === "keyurl" && r.status === 200) {
    selected = matchParams(JSON.parse(bytes).response);
    keys.clear();
  }
  return { status: r.status, bytes, headers: r.headers };
}
// Only public metadata on the same approved HTTPS host. Never include
// account information, handles, referral data, a signature or a cookie.
// One open connection serves every read for a while, so ask once a minute.
// The SDK reads the same list before an encryption and shares this answer.
let warming;
const lists = new Map();
function keyList(url, load) {
  const known = lists.get(url);
  if (known && performance.now() - known.at < 60000) return known.answer;
  const entry = { at: Infinity, answer: load() };
  lists.set(url, entry);
  entry.answer.then(r => {
    if (r.status === 200) entry.at = performance.now();
    else lists.delete(url);
  }, () => lists.delete(url));
  return entry.answer;
}
export function warmRelayer() {
  const work = route("https://" + relayer + "/v2/keyurl").then(
    res => emit({step:res.ok ? "relayer-ready" : "relayer-unavailable"}),
    () => emit({step:"relayer-unavailable"}));
  const done = work.finally(() => { if (warming === done) warming = undefined; });
  return warming = done;
}
globalThis.fetch = route;
