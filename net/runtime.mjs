import { useAcl } from "./acl.mjs";
import { readWithPermitCheck } from "./permit-check.mjs";
import { route } from "./link.mjs";
import { RPC } from "./policy.mjs";
import * as X from "./common.mjs";
import { ethers as E } from "ethers";
import { ml_dsa65 as pq } from "@noble/post-quantum/ml-dsa.js";
import { ZamaSDK, createConfig, MemoryStorage } from "@zama-fhe/sdk";
import { bscTestnet } from "@zama-fhe/sdk/chains";
import { bscTestnet as chain } from "viem/chains";
import { ViemProvider } from "@zama-fhe/sdk/viem";
import { node } from "@zama-fhe/sdk/node";
import { MlDsa65PermitSigner } from "./adapter.mjs";
import { createPublicClient, http, hexToBytes } from "viem";
const d = {
  implCodeHash:
    "0x238818d9d8ab2447f1885cdf66526499929e647658deb248b102b522f332a78d",
  epCodeHash:
    "0x9bb19c12079ada979da5294aa219ee5a12a2ce797272b14344e38302a2835a98",
};
const provider = (host) => {
  const req = new E.FetchRequest("https://" + host);
  req.timeout = 235000;
  req.setThrottleParams({maxAttempts:3,slotInterval:500});
  req.getUrlFunc = async (r) => {
    const res = await route(r.url, {
      method: r.method,
      headers: { "content-type": "application/json" },
      body: Buffer.from(r.body).toString(),
    });
    return {
      statusCode: res.status,
      statusMessage: res.statusText,
      headers: Object.fromEntries(res.headers),
      body: new Uint8Array(await res.arrayBuffer()),
    };
  };
  return new E.JsonRpcProvider(req, 97, {
    staticNetwork: true,
    cacheTimeout: -1,
    // The primary accepts 30 reads at once, so a whole review fits in one
    // request. The secondary refuses more than five (both on 2027-01-01).
    batchMaxCount: host===RPC[1] ? 24 : 5,
    batchStallTime: 8,
  });
};
const p = provider(RPC[1]),
  q = provider(RPC[0]),
  { ct, ep } = X.bindings(p);
// The BNB and OnFinality hosts are pinned independently of the write path.
// Serialize the public OnFinality reads to avoid bursts on its free endpoint.
import {historyRPC,archiveRPC} from "./policy.mjs";
import {dropped} from "./inbox.mjs";
function historyNode(url,operator,code){
  let queue=Promise.resolve(),next=0,blockedUntil=0;
  const busy=()=>Object.assign(Error("throttled"),{code:"H"+code+"S429_busy",retrySeconds:Math.ceil((blockedUntil-Date.now())/1000)});
  async function read(method,params,items=null){
    if(!["eth_chainId","eth_getBlockByNumber","eth_getLogs","eth_getTransactionReceipt"].includes(method))throw Error("scan method");
    if(Date.now()<blockedUntil)throw busy();
    if(operator==="onfinality"){
      await new Promise(done=>setTimeout(done,Math.max(0,next-Date.now())));
      next=Date.now()+2400;
    }
    const res=await route(url,{method:"POST",headers:{"content-type":"application/json","accept-encoding":"gzip, br"},
      body:JSON.stringify(items??{jsonrpc:"2.0",id:1,method,params})});
    if(res.status===429){
      const value=res.headers.get("retry-after")??"";
      const delay=/^\d+$/.test(value)?Number(value)*1000:Date.parse(value)-Date.now();
      blockedUntil=Date.now()+Math.max(90000,delay||0);
      throw busy();
    }
    const json=await res.json();
    if(operator==="publicnode" && res.status===200 && dropped(json,items,method))throw Object.assign(Error("pruned"),{code:"H0S200_4444"});
    if(items && res.status===200 && Array.isArray(json) && !json.some(m=>m.error))return json;
    if(items && res.status===200 && Array.isArray(json) && json.some(m=>m.error)){
      if(operator==="publicnode" && json.some(m=>m.error?.code===4444) &&
         json.every(m=>!m.error || m.error.code===4444))throw Object.assign(Error("pruned"),{code:"H0S200_4444"});
      throw Error("range");
    }
    if(res.status!==200 || json.error || json.id!==1 || !json.result){
      const e=Error("network");
      e.code="H"+code+"S"+res.status+"_"+(Number.isSafeInteger(json?.error?.code)?String(json.error.code).replace("-","N"):"empty");
      throw e;
    }
    return json.result;
  }
  return Object.freeze({operator,batch(items){
    if(!["bnb","publicnode","pinax"].includes(operator))throw Error("batch operator");
    return read("eth_getLogs",null,items);
  },send(method,params){
    if(operator!=="onfinality")return read(method,params);
    const result=queue.then(()=>read(method,params));
    queue=result.catch(()=>{});
    return result;
  }});
}
const bnbHistory=historyNode(archiveRPC[0],"bnb",1);
export const scanNodes=Object.freeze([bnbHistory,historyNode("https://"+historyRPC[0]+"/","publicnode",0)]);
export const bulkNodes=Object.freeze([bnbHistory,historyNode(archiveRPC[2],"pinax",3)]);
export const archiveNodes=Object.freeze([bnbHistory,historyNode(archiveRPC[1],"onfinality",2)]);
const transport = (url) => (options) => {
  const t = http(url, { batch: { wait: 6, batchSize: 12 }, fetchFn: route, retryCount: 0, timeout: 235000 })(options);
  if (url !== bscTestnet.network) return t;
  // Share the same JSON-RPC queue and Nym HTTPS connection for the
  // identical BSC endpoint. The second provider stays independent.
  if (new URL(url).host !== RPC[1]) throw Error("conflict");
  const read = ({method,params}) => {
    if (!["eth_call","eth_chainId","eth_getCode","eth_getBlockByNumber","eth_blockNumber"].includes(method))
      throw Error("unsupported SDK read");
    return p.send(method,params ?? []);
  };
  return { ...t, request: req => useAcl(req, () => readWithPermitCheck(read, req)) };
};
const client = createPublicClient({
  chain,
  transport: transport(bscTestnet.network),
});
const v = bscTestnet.keyVerification.chain,
  // Zama's public key check. It asks for the chain number before each step too.
  reader = createPublicClient({ transport: (options) => {
    const t = transport(v.network)(options), read = req => t.request(req);
    return { ...t, request: req => readWithPermitCheck(read, req) };
  } });
const scoped = {
  ...bscTestnet,
  network: { request: (a) => client.request(a) },
  keyVerification: {
    ...bscTestnet.keyVerification,
    chain: { ...v, network: { request: (a) => reader.request(a) } },
  },
};
function sdkFor(signer) {
  return new ZamaSDK(
    createConfig({
      chains: [scoped],
      provider: new ViemProvider({ publicClient: client }),
      relayers: { 97: node({ batchRpcCalls: true, fetchRetries: 0 }) },
      storage: new MemoryStorage(),
      telemetry: false,
      // More threads than this make the encryption proof slower: 4.3 s with 8
      // and 9.5 s with all 56 of one computer.
      runtime: { numberOfThreads: Math.max(1,Math.min(8,navigator.hardwareConcurrency || 1)) },
      // Official v4 creates only Permit V2 for new grants.
      permitTTL: 1,
      ...(signer ? { signer } : {}),
    }),
  );
}
export { E, X, p, q, ct, ep, d, client, reader, sdkFor, MlDsa65PermitSigner, pq };
