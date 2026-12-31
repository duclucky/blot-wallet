// Public read-only check that BSC Testnet verifies ML-DSA-65 at 0x71.
import {ml_dsa65 as pq} from "@noble/post-quantum/ml-dsa.js";
import {ethers as E} from "ethers";
const {publicKey,secretKey}=pq.keygen(),msg=E.randomBytes(32),sig=pq.sign(msg,secretKey),bad=Uint8Array.from(sig);bad[9]^=1;
for(const url of ["https://bsc-testnet.bnbchain.org/","https://bsc-testnet.rpc.sentio.xyz/"]){
  const ask=async(method,params)=>(await (await fetch(url,{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({jsonrpc:"2.0",id:1,method,params})})).json());
  const call=s=>ask("eth_call",[{to:E.zeroPadValue("0x71",20),data:E.concat([publicKey,msg,s])},"latest"]);
  const [a,b,n]=[await call(sig),await call(bad),await ask("eth_blockNumber",[])];
  console.log(new URL(url).hostname,"block",Number(n.result),"valid",a.result??a.error?.message,"altered",b.result??b.error?.message);
}
