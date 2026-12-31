import assert from "node:assert/strict";
import {ethers as E} from "ethers";
import {EP,epABI} from "./common.mjs";
const ep=new E.Interface(epABI),event=ep.getEvent("UserOperationEvent").topicHash;
export const byDigest=digest=>[event,digest];
export const bySender=sender=>[event,null,E.zeroPadValue(sender,32).toLowerCase()];
// Both providers used for sending refuse eth_getLogs, so public history nodes
// answer instead. The result only names transactions worth checking. Callers
// must confirm each one from two independent receipts. No answer proves nothing.
//
// A digest names one operation, as a receipt query does. A sender filter tells
// the history provider which account is asking, so only recovery uses it.
export const windows={pinax:49000,publicnode:8000,bnb:4900};
const batchSize=20,reach=8000000;
export async function locate(nodes,tip,start,topics){
  assert(Number.isSafeInteger(tip)&&Number.isSafeInteger(start)&&start>0);
  const from=Math.max(1,start-16),query=(a,b)=>({address:EP,fromBlock:E.toQuantity(a),toBlock:E.toQuantity(b),topics});
  const parse=raw=>{
    assert(Array.isArray(raw));
    return raw.filter(l=>!l.removed).map(l=>{
      assert(E.getAddress(l.address)===EP&&topics.every((t,i)=>!t||t===l.topics[i]?.toLowerCase())&&E.isHexString(l.transactionHash,32));
      const {args}=ep.parseLog(l);
      return {hash:l.transactionHash,digest:args.userOpHash,sender:args.sender,nonce:args.nonce};
    });
  };
  if(tip<from)return [];
  if(tip-from<windows.bnb){
    // Any source with a match is enough. An empty answer may only be behind.
    let empty=false;
    const reads=nodes.map(async node=>{
      const found=parse(await node.send("eth_getLogs",[query(from,tip)]));
      if(!found.length){empty=true;throw Error("empty");}
      return found;
    });
    return Promise.any(reads).catch(e=>{if(empty)return [];throw e.errors?.[0]??e;});
  }
  let failure;
  for(const node of nodes.filter(n=>n.operator!=="bnb")){
    const width=windows[node.operator],last=Math.min(tip,from+reach);
    if(node.operator==="publicnode"&&last-from>width*batchSize*4)continue;
    try{
      for(let a=from;a<=last;){
        const body=[];
        for(;a<=last&&body.length<batchSize;a+=width)
          body.push({jsonrpc:"2.0",id:body.length+1,method:"eth_getLogs",params:[query(a,Math.min(a+width-1,last))]});
        const reply=await node.batch(body);
        assert(Array.isArray(reply)&&reply.length===body.length&&reply.every(r=>Array.isArray(r.result)));
        const found=reply.flatMap(r=>parse(r.result));
        if(found.length)return found;
      }
      return [];
    }catch(e){failure=e;}
  }
  throw failure??Error("range");
}
