import { decode } from "./wire.mjs";
import { openTunnel, mixFetch } from "./tunnel.mjs";
import { resolver } from "./dns.mjs";
import { tag } from "./policy.mjs";
process.once("disconnect", () => process.exit());
try {
  const tunnel = await openTunnel(process.argv[2] === "--first-read");
  const resolve = resolver(tunnel);
  process.on("message", async (q) => {
    try {
      tag(q.url, q.method, q.body);
      if (q.headers.authorization || q.headers.cookie)
        throw Error();
      const host = new URL(q.url).hostname;
      const before = performance.now();
      await resolve(host, q.warm, q.permit);
      const start = performance.now();
      const res = await mixFetch(q.url, {
        method: q.method,
        body: q.body,
        headers: q.headers,
        redirect: "error",
        signal: AbortSignal.timeout(75000),
      });
      const headers = {};
      for (const k of ["content-type", "content-range", "etag", "retry-after"])
        if (res.headers.has(k)) headers[k] = res.headers.get(k);
      const raw = Buffer.from(await res.arrayBuffer());
      const encoding=(res.headers.get("content-encoding") || "identity").toLowerCase().trim();
      const bytes=decode(raw,encoding);
      process.send({
        download:bytes.length,
        encoding, received:raw.length, sent:Buffer.byteLength(q.body ?? ''),
        id: q.id,
        status: res.status,
        headers,
        data: bytes.toString("base64"),
        dnsWait: Math.round(start-before),
        wire: Math.round(performance.now()-start),
      });
    } catch {
      process.send({ id: q.id, failed: true });
    }
  });
  process.send({ online: true });
} catch (e) {
  process.send({ online: false, reason: e.name });
  process.exitCode = 1;
  process.disconnect();
}
