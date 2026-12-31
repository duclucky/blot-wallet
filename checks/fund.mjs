// Runs the wallet's "Get test money" step against the live state of BSC
// Testnet on both providers. Read only: the account's code is supplied with the
// call, so nothing is signed, sent or deployed. Direct requests, no real wallet.
import assert from "node:assert/strict";
import {ethers as E} from "ethers";
import * as X from "../net/common.mjs";
import {factory,fa,impl} from "../net/factory.mjs";
import {assetOperation,checkAssetLogs,TEST_UNITS} from "../net/assets.mjs";
import {cap} from "../net/rules.mjs";
const owner=E.hexlify(E.randomBytes(32));
for(const host of ["bsc-testnet.bnbchain.org","bsc-testnet.rpc.sentio.xyz"]){
  const p=new E.JsonRpcProvider("https://"+host,97,{staticNetwork:true,batchMaxCount:1});
  const sender=await new E.Contract(factory,fa,p).predict(owner);
  const plan={chain:97,cap,sender,to:sender,active:true,nonce:"0",units:TEST_UNITS,kind:"fund"};
  const op=assetOperation(plan,owner);
  const runtime=E.concat(["0x363d3d373d3d3d363d73",impl,"0x5af43d82803e903d91602b57fd5bf3",owner]);
  assert.equal(E.dataLength(runtime),77);
  const call={from:X.EP,to:sender,data:op.callData,gas:"0x17a6b0"};
  const state={[sender]:{code:runtime}};
  assert.equal(await p.send("eth_call",[call,"latest",state]),"0x");
  let logs="logs not offered";
  try{
    const [block]=await p.send("eth_simulateV1",[{blockStateCalls:[{stateOverrides:state,calls:[call]}]},"latest"]);
    const [r]=block.calls;assert.equal(r.status,"0x1");
    checkAssetLogs(r.logs.map(l=>({...l,address:E.getAddress(l.address)})),plan);
    logs=`receipt accepted by the wallet, ${Number(r.gasUsed)} gas`;
  }catch(e){if(e.code==="ERR_ASSERTION")throw e;}
  console.log("pass ",host,logs);p.destroy();
}
