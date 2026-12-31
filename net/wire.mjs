import { gunzipSync, brotliDecompressSync } from "node:zlib";

export function decode(bytes, encoding) {
  const opts={maxOutputLength: 2 * 1024 * 1024};
  switch (encoding) {
    case "identity": return bytes;
    case "br": return brotliDecompressSync(bytes,opts);
    case "gzip": return gunzipSync(bytes,opts);
    default: throw Error("unsupported encoding");
  }
}
