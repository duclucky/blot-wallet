import { isHexString, ZeroHash } from "ethers";
import { setTimeout as delay } from "node:timers/promises";

// These endpoints can only suggest a transaction hash. The two independent
// receipt checks still establish inclusion, operation scope and request id.
export async function earlyInclusion(ack, logs, bundler, verify, mark, pause=delay) {
  let found=false;
  async function read(source, start, name) {
    await start;
    for(let i=0;i<3&&!found;i++){
      if(i)await pause(350);
      if(found)break;
      let hash;
      try { hash=await source(); } catch { break; }
      if(!found && isHexString(hash,32) && hash!==ZeroHash){
        found=true;
        mark(name);
        return hash;
      }
    }
    throw Error("no hint");
  }
  // A delayed acknowledgement must not serialize both discovery paths.
  // The hash query goes only to the same bundler, never a second writer.
  const start=Promise.race([ack,pause(1600)]);
  // Logs are optional. The providers used for sending refuse eth_getLogs.
  const jobs=[...(logs?[read(logs,pause(1400),"hint-entrypoint")]:[]),read(bundler,start,"hint-bundler")];
  try {
    const hash=await Promise.any(jobs).catch(()=>undefined);
    // Start both receipt checks while a slower hint or ack is in flight.
    return await verify(hash);
  } finally {
    await Promise.allSettled([...jobs,ack]);
  }
}
