import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { spawnSync } from "node:child_process";

test("the restricted payment worker persists a receipt exactly once", t => {
  const base = tmpdir();
  const dir = fs.mkdtempSync(join(base, "journal-"));
  const file = join(dir, "receipt.json");
  t.after(() => {
    if (fs.existsSync(file)) fs.unlinkSync(file);
    fs.rmdirSync(dir);
  });
  const args = [
    "--permission",
    "--allow-fs-read=" + import.meta.dirname,
    "--allow-fs-read=" + dir,
    "--allow-fs-write=" + dir,
    "--input-type=module",
    "-e",
    `import {writeOnce} from "${new URL("./journal.mjs", import.meta.url)}";
     if (process.permission.has("net")) throw Error("unexpected network");
     writeOnce(process.argv[1], {status:process.argv[2]});`,
    file,
  ];
  const run = value => spawnSync(process.execPath, [...args, value], { encoding:"utf8" });
  const first = run("sealed");
  assert.equal(first.status, 0, first.stderr);
  const repeat = run("duplicate");
  assert.notEqual(repeat.status, 0);
  assert.match(repeat.stderr, /EEXIST/);
  assert.deepEqual(JSON.parse(fs.readFileSync(file)), {status:"sealed"});
});
