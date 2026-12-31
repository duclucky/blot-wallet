import { fork } from "node:child_process";
import { createInterface } from "node:readline";
import { join } from "node:path";
import { RoutePool, requestTimeout, bootTimeout, fastStart } from "./recovery.mjs";
if (!process.permission || process.permission.has("net")) throw Error("Offline broker required");
const bin = import.meta.dirname,
  data = process.argv[2];
const trace = process.argv.includes("--trace");
let timing = [], action = "", permit = false, monitoring = false;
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
  const args = (fastStart(action, generation) || action==="scan") ? ["--first-read"] : [];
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
    alive = true;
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
      log({ generation, online: r.online, ms: Date.now() - started });
      wake(r.online);
    } else wait.get(r.id)?.(r);
  });
  return {
    async request(q,attempt) {
      if (!(await ready) || !alive) throw Error("offline");
      return new Promise((resolve) => {
        const done = (r) => {
          clearTimeout(deadline);
          wait.delete(q.id);
          resolve(r);
        };
        const deadline = setTimeout(
          () => done({ failed: true }),
          requestTimeout(q,attempt),
        );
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
    r = await pool.run({ ...q, action, warm: false, permit });
  } catch {
    r = { failed: true };
  }
  log({
    ...(action==="scan"?{source:new URL(q.url).hostname}:{}),
    request: q.kind, encoding:r.encoding, received:r.received, sent:r.sent,
    download: r.download, dnsWait: r.dnsWait, wire: r.wire, upload: Buffer.byteLength(q.body ?? ''),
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
  if (e.step === "account-permit") permit = true;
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
      permit = false;
      action = task.action;
      pool.armed=false;
      monitoring=action==="scan" && task.monitor===true;
      // Start only on a user-initiated network action. No account data is
      // needed while the engine starts, and lock still ends this process.
      if (["connect","fees","review","scan"].includes(action)) pool.prepare();
      timing = [];
      last = Date.now();
      log({ action: task.action, index });
    }
    if (!task.action) log({ step: "local-sign-end" });
    engine.stdin.write(l + "\n");
  })
  .on("close", end);
