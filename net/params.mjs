import { createHash } from "node:crypto";
import { bucket } from "./policy.mjs";
// Public BSC 97 parameter snapshots only. The SDK still independently verifies
// the complete bytes against KMSGeneration before using them for encryption.
const pins = {
  publicKeyBytes: ["1809251394333065553493296640760748560207343510400633813116524750123642650627",33018,"1e18dd0084362fbe7cf1be0bb8a867ed8d568e66d0915f6d57145998cc15b2ba"],
  crsBytes: ["2261564242916331941866620800950935700259179388000792266395655937654553313284",4571368,"23ea32659dc8e503e2c4d6381b9012ab1407a1b3f5aa13482c1280eff5434389"],
};
export function matchParams(response) {
  const map = new Map();
  for (const [name, obj] of Object.entries({
    publicKeyBytes: response?.fheKeyInfo?.[0]?.fhePublicKey,
    crsBytes: response?.crs?.[2048]
  })) {
    const url = obj?.urls?.[0];
    if (obj?.dataId !== pins[name][0] || typeof url !== "string" ||
        !url.startsWith("https://" + bucket + "/") || map.has(url)) return new Map();
    map.set(url, name);
  }
  return map;
}
export function readPinned(name, prefix, read) {
  if (!name || !prefix) return;
  const [, size, digest] = pins[name];
  const step = 49152;
  const parts = [Buffer.from(prefix, "base64")];
  if (parts[0].length !== Math.min(size,step)) return;
  for (let i=step; i<size; i+=step) {
    const part = read("part-f324b4de26428508f5dac71a258528af04664bc510bfc20d047685ea64d9cb1b-" + i);
    if (part?.length !== Math.min(step,size-i)) return;
    parts.push(part);
  }
  const bytes = Buffer.concat(parts);
  if (createHash("sha256").update(bytes).digest("hex") === digest) return bytes;
}
