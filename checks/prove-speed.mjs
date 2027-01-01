// Times one encryption proof on this computer with different thread counts.
// Public keys only, asked for directly. Nothing is sent: the request that would
// hand the encrypted value to the relayer is stopped. Usage: node checks/prove-speed.mjs <threads>
import {ZamaSDK,createConfig,MemoryStorage} from "@zama-fhe/sdk";
import {bscTestnet} from "@zama-fhe/sdk/chains";
import {ViemProvider} from "@zama-fhe/sdk/viem";
import {node} from "@zama-fhe/sdk/node";
import {createPublicClient,http} from "viem";
const count=process.argv[2];
if(count)Object.defineProperty(navigator,"hardwareConcurrency",{value:Number(count)});
const plain=globalThis.fetch;let sent;
globalThis.fetch=async(i,o)=>{const u=String(i.url??i),m=(o?.method??i.method??"GET").toUpperCase();if(m==="POST"&&/input-proof/.test(u)){sent=performance.now();throw Error("stopped here")}return plain(i,o)};
const client=createPublicClient({transport:http(bscTestnet.network)});
const sdk=new ZamaSDK(createConfig({chains:[bscTestnet],provider:new ViemProvider({publicClient:client}),relayers:{97:node({batchRpcCalls:true,fetchRetries:0})},storage:new MemoryStorage(),telemetry:false}));
await sdk.relayer.fetchFheEncryptionKeyBytes();
const times=[];
for(let i=0;i<2;i++){const t=performance.now();sent=undefined;
  try{await sdk.encrypt({values:[{type:"euint64",value:1000n}],contractAddress:"0xbD875FBC6048461f703691793049Da082CeF9e78",userAddress:"0x000000000000000000000000000000000000dEaD"});}catch(e){if(!sent)console.log(String(e.cause?.message??e.message).slice(0,200))}
  times.push(((sent??NaN)-t)/1000);}
console.log("threads",count??navigator.hardwareConcurrency,"first",times[0].toFixed(1),"s, second",times[1].toFixed(1),"s");process.exit(0);
