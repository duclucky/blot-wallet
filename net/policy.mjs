import {ownerToken} from "./owner-deployment.mjs";
export const RPC = [
  "bsc-testnet.rpc.sentio.xyz",
  "bsc-testnet.bnbchain.org",
];
export const bucket =
  "zama-mpc-testnet-public-efd88e2b.s3.eu-west-1.amazonaws.com";
export const relayer = "relayer.testnet.zama.org";
export const historyRPC=["bsc-testnet-rpc.publicnode.com"];
export const archiveRPC=["https://bsc-prebsc-dataseed.bnbchain.org/","https://bnb-testnet.api.onfinality.io/public","https://chapel.rpc.pinax.network/"];
const entryPoint="0x4337084D9E255Ff0702461CF8895CE9E3b5Ff108";
// Recovery only. One operation by its digest, or one account's operations.
const operationTopics=t=>Array.isArray(t)&&t[0]==="0x49628fd1471006c1482da88028e9ce4dbb080b815c9b0344d39e5a8e6ec1419f"&&
  (t.length===2?/^0x[0-9a-f]{64}$/.test(t[1]):t.length===3&&t[1]===null&&/^0x0{24}[0-9a-f]{40}$/.test(t[2]));
export function tag(url, method, body) {
  const u = new URL(url);
  if (u.protocol !== "https:" || u.port || u.username || u.password)
    throw Error("origin denied");
  const h = u.hostname;
  if(url==="https://public.pimlico.io/v2/97/rpc" && method==="POST"){
    const {method:m,params}=JSON.parse(body);
    if(Array.isArray(params)){
      if(["eth_chainId","eth_supportedEntryPoints"].includes(m)&&!params.length)return m;
      if(m==="eth_getUserOperationReceipt"&&params.length===1&&/^0x[0-9a-f]{64}$/.test(params[0]))return m;
      if(m==="eth_sendUserOperation"&&params.length===2&&
         params[1]===entryPoint && !params[0].paymaster)return m;
    }
    throw Error("bundler denied");
  }
  if((archiveRPC.includes(url) || url==="https://"+historyRPC[0]+"/") && method==="POST"){
    const r=JSON.parse(body),a=r.params;
    if(Array.isArray(r)){
      if(!r.length || r.length>20)throw Error("history batch size");
      return r.map((entry,i)=>{
        if(entry?.id!==i+1 || entry.jsonrpc!=="2.0" || !["eth_chainId","eth_getBlockByNumber","eth_getLogs","eth_getTransactionReceipt"].includes(entry.method))
          throw Error("history batch item");
        return tag(url,method,JSON.stringify(entry));
      }).join("+");
    }
    const height=x=>typeof x==="string" && /^0x[0-9a-f]{1,14}$/i.test(x);
    if(!Array.isArray(a) || Object.keys(r).some(k=>!["method","params","id","jsonrpc"].includes(k)))throw Error("archive request");
    if(r.method==="eth_chainId" && !a.length)return r.method;
    if(r.method==="eth_getBlockByNumber" && a.length===2 && (height(a[0])||a[0]==="finalized") && a[1]===false)return r.method;
    if(r.method==="eth_getTransactionReceipt" && a.length===1 && /^0x[a-f0-9]{64}$/i.test(a[0]))return r.method;
    if(r.method==="eth_getLogs" && a.length===1 && a[0]?.address===entryPoint &&
       Object.keys(a[0]).sort().join(",")==="address,fromBlock,toBlock,topics" && operationTopics(a[0].topics) &&
       height(a[0].fromBlock) && height(a[0].toBlock) && BigInt(a[0].toBlock)>=BigInt(a[0].fromBlock) &&
       BigInt(a[0].toBlock)-BigInt(a[0].fromBlock)<(url===archiveRPC[2]?50000n:8192n))return r.method;
    if(r.method==="eth_getLogs" && a.length===1 && Object.keys(a[0]).sort().join(",")==="address,fromBlock,toBlock,topics" &&
       (a[0].address==="0xbD875FBC6048461f703691793049Da082CeF9e78" ||
        (a[0].address===ownerToken && a[0].topics?.[0]==="0x87061fd1a5b3714805472c94c9eb8a6b8491992ee77791aa2594be67b92fd962" &&
         height(a[0].fromBlock) && height(a[0].toBlock) && BigInt(a[0].toBlock)-BigInt(a[0].fromBlock)<512n)) &&
       Array.isArray(a[0].topics) && a[0].topics.length===1 &&
       ["0x67500e8d0ed826d2194f514dd0d8124f35648ab6e3fb5e6ed867134cffe661e9",
        "0x87061fd1a5b3714805472c94c9eb8a6b8491992ee77791aa2594be67b92fd962"].includes(a[0].topics[0]) &&
       height(a[0].fromBlock) && height(a[0].toBlock) && BigInt(a[0].toBlock)>=BigInt(a[0].fromBlock) &&
       BigInt(a[0].toBlock)-BigInt(a[0].fromBlock)<8192n)return r.method;
    throw Error("Only public history reads allowed");
  }
  if (
    h === "ethereum-sepolia-rpc.publicnode.com" &&
    method === "POST" &&
    u.pathname === "/"
  ) {
    const names = [JSON.parse(body)].flat().map((x) => x.method);
    if (
      names.length &&
      names.every((n) =>
        [
          "eth_call",
          "eth_chainId",
          "eth_getCode",
          "eth_blockNumber",
          "eth_getBlockByNumber",
        ].includes(n),
      )
    )
      return "keyVerifier:" + names.join("+");
    throw Error("read only key verifier");
  }
  if (RPC.includes(h) && method === "POST" && u.pathname === "/") {
    const names = [JSON.parse(body)].flat().map((x) => x.method);
    if (
      !names.length ||
      names.some(
        (n) =>
          !/^eth_(chainId|call|gasPrice|getTransactionCount|getCode|getStorageAt|getBalance|getBlockByNumber|estimateGas|getBlockReceipts|getTransactionReceipt|getTransactionByHash|blockNumber|feeHistory|maxPriorityFeePerGas)$/.test(
            n,
          ),
      )
    )
      throw Error("RPC denied");
    return names.join("+");
  }
  if (h === bucket && method === "GET") return "keyBytes";
  if (h === relayer) {
    const m =
      /^\/(?:v2\/(keyurl|input-proof|public-decrypt)|v3\/(user-decrypt))(\/[^/]+)?\/?$/.exec(
        u.pathname,
      );
    if (m && method === (m[1] === "keyurl" || m[3] ? "GET" : "POST"))
      return (m[1] || m[2]) + (m[3] ? "-poll" : "");
  }
  throw Error("request denied");
}
