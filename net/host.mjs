import { fork } from "node:child_process";
import { createInterface } from "node:readline";
import { join } from "node:path";
import { purpose } from "./dns.mjs";
import { RoutePool, replayable, requestTimeout, bootTimeout, fastStart, silence } from "./recovery.mjs";
if (!process.permission || process.permission.has("net")) throw Error("Offline broker required");
const bin = import.meta.dirname,
  data = process.argv[2];
const trace = process.argv.includes("--trace");
let timing = [], action = "", use = "", monitoring = false;
const log = (x) => {
  x = { ...x, at: Date.now() - start };
  if (timing.length < 128 && !x.error) timing.push(x);
  if (trace) process.stderr.write(JSON.stringify(x) + "\n");
};
const env = {
  SystemRoot: process.env.SystemRoot,
  TEMP: process.env.TEMP,
  TMP: process.env.TMP,
  NODE_NO_WARNINGS: "1",
};
const send = (x) => process.stdout.write(JSON.stringify(x) + "\n");
const start = Date.now();
let index = 0,
  last = 0;
function open(generation) {
  const started = Date.now();
  const args = fastStart(action, generation) ? ["--first-read"] : [];
  const child = fork(join(bin, "gateway.mjs"), args, {
    execArgv: [
      "--permission",
      "--allow-net",
      "--allow-worker",
      "--allow-fs-read=" + bin,
    ],
    cwd: bin,
    env,
    windowsHide: true,
    stdio: ["ignore", "ignore", "ignore", "ipc"],
  });
  let wake,
    alive = true,
    opened = false,
    answered = false,
    fixed = 0; // Requests that must not be sent twice.
  const ready = new Promise((resolve) => (wake = resolve)),
    wait = new Map();
  const timer = setTimeout(() => {
    log({generation,online:false,ms:Date.now()-started,step:"tunnel-timeout"});
    stop();
  }, bootTimeout(action,generation));
  function stop() {
    if (!alive) return;
    alive = false;
    clearTimeout(timer);
    wake(false);
    for (const f of wait.values()) f({ failed: true });
    if (child.exitCode === null) child.kill();
  }
  child.on("exit", () => {
    const unexpected=alive && !wait.size;
    stop();
    if(unexpected)pool.idleLoss(generation);
  });
  child.on("error", stop);
  child.on("message", (r) => {
    if ("online" in r) {
      clearTimeout(timer);
      opened = r.online === true;
      log({ generation, online: r.online, ms: Date.now() - started });
      wake(r.online);
    } else {
      if (!r.failed) answered = true;
      wait.get(r.id)?.(r);
    }
  });
  return {
    // Open, yet nothing ever came back. Not the same as a tunnel that never opened.
    get silent() { return opened && !answered; },
    get fixed() { return fixed; },
    async request(q,attempt) {
      if (!(await ready) || !alive) throw Error("offline");
      return new Promise((resolve) => {
        const again = replayable(q.kind);
        if (!again) fixed++;
        const done = (r) => {
          clearTimeout(deadline);
          clearTimeout(quiet);
          if (wait.delete(q.id) && !again) fixed--;
          resolve(r);
        };
        const deadline = setTimeout(
          () => done({ failed: true }),
          requestTimeout(q,attempt),
        );
        // Never close a tunnel under a request that cannot be repeated.
        const limit = again ? silence(attempt) : Infinity;
        const quiet = limit === Infinity ? undefined : setTimeout(() => {
          if (answered || fixed) return;
          log({ generation, step: "tunnel-silent" });
          done({ failed: true });
        }, limit);
        wait.set(q.id, done);
        child.send(q, (e) => {
          if (e) done({ failed: true });
        });
      });
    },
    close: stop,
  };
}
const pool = new RoutePool(open);
const engine = fork(join(bin, "engine.mjs"), [data], {
  execArgv: [
    "--permission",
    "--allow-worker",
    "--allow-fs-read=" + bin,
    "--allow-fs-read=" + data,
    "--allow-fs-write=" + data,
  ],
  env,
  cwd: bin,
  windowsHide: true,
  stdio: ["pipe", "pipe", "ignore", "ipc"],
});
function end() {
  pool.close();
  if (engine.exitCode === null) engine.kill();
  process.exit();
}
engine.on("exit", end);
engine.on("error", end);
engine.on("message", async (q) => {
  const t = Date.now();
  let r;
  try {
    r = await pool.run({ ...q, action, use });
  } catch {
    r = { failed: true };
  }
  log({
    ...(action==="scan"?{source:new URL(q.url).hostname}:{}),
    request: q.kind, encoding:r.encoding, received:r.received, sent:r.sent,
    download: r.download, waited: r.waited, wire: r.wire, upload: Buffer.byteLength(q.body ?? ''),
    status: r.status || 0,
    ...(["public-decrypt","public-decrypt-poll"].includes(q.kind)&&r.status===202
      ? {retryAfterSec:/^[0-9]{1,4}$/.test(r.headers?.["retry-after"])?Number(r.headers["retry-after"]):null}
      : {}),
    ms: Date.now() - t,
    gen: pool.generation,
  });
  if (engine.connected) engine.send({ ...r, id: q.id });
});
createInterface({ input: engine.stdout }).on("line", (l) => {
  const e = JSON.parse(l);
  if (e.challenge) {
    log({ step: "local-sign-start" });
    send(e);
  }
  else if (e.answer || e.failure) {
    pool.armed=monitoring && !!e.answer;
    const ms = Date.now() - last;
    log({ index, ms, result: e.failure ?? "ok", generation: pool.generation });
    send({ ...e, timing, index: index++, ms, generation: pool.generation });
  } else if (e.step || e.error || e.material || e.isolated) log(e);
});
createInterface({ input: process.stdin })
  .on("line", (l) => {
    const task = JSON.parse(l);
    if (task.action) {
      action = task.action;
      use = purpose(task);
      pool.armed=false;
      monitoring=action==="scan" && task.monitor===true;
      // This process starts only for a network action. Open the tunnel while
      // the engine loads. It needs no account data, and lock still ends it.
      pool.prepare();
      timing = [];
      last = Date.now();
      log({ action: task.action, index });
    }
    if (!task.action) log({ step: "local-sign-end" });
    engine.stdin.write(l + "\n");
  })
  .on("close", end);
