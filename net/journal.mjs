import fs from "node:fs";

// Node denies fsync under --permission. Request write-through on the exclusive
// file open instead, so the worker never needs broader filesystem privileges.
export function writeOnce(path, value) {
  const { O_WRONLY, O_CREAT, O_EXCL, O_SYNC } = fs.constants;
  if (!O_SYNC) throw Error("Write-through unavailable");
  fs.writeFileSync(path, JSON.stringify(value), {
    flag: O_WRONLY | O_CREAT | O_EXCL | O_SYNC,
    mode: 0o600,
  });
}
