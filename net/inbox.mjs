import assert from "node:assert/strict";
import { ethers as E } from "ethers";
import { T, tokenABI } from "./common.mjs";
const token = new E.Interface(tokenABI);
const event = token.getEvent("ConfidentialTransfer").topicHash;
const number = h => {
  assert(typeof h === "string" && /^0x[0-9a-f]+$/i.test(h));
  const n=Number(BigInt(h));assert(Number.isSafeInteger(n));return n;
};
const digest = h => {assert(E.isHexString(h,32));return h.toLowerCase()};
export function parseMoves(raw,from,to) {
  assert(Array.isArray(raw) && raw.length<1000);
  const keys=new Set(), result=[];
  for (const row of raw) {
    const block=number(row.blockNumber),index=number(row.logIndex);
    assert(block>=from && block<=to && !row.removed && E.getAddress(row.address)===T);
    assert(row.topics.length===4 && row.topics[0]===event && row.data==="0x");
    const {args}=token.parseLog(row);
    const hash=digest(row.transactionHash),canonical=digest(row.blockHash);
    const key=canonical+":"+index;
    assert(!keys.has(key));keys.add(key);
    result.push({block,index,hash,canonical,from:args.from,to:args.to,handle:digest(args.amount)});
  }
  return result.sort((a,b)=>b.block-a.block || b.index-a.index);
}
function independent(pair){
  assert(pair.length===2 && pair[0]!==pair[1] && pair[0].operator==="bnb" &&
    ["publicnode","onfinality","pinax"].includes(pair[1].operator),"independent history sources required");
}
async function header(provider,height){
  const raw=await provider.send("eth_getBlockByNumber",[height,false]);
  return {height:number(raw.number),hash:digest(raw.hash)};
}
export async function scan(pair,account,cursor=0,previous="",older=0,width=512,latest=false) {
  independent(pair);
  if(archiveWidths.includes(width)){
    assert(latest===false);
    return archivePage(pair,account,cursor,previous,older,width);
  }
  const [left,right]=pair;
  const both=async fn=>{
    const [a,b]=await Promise.all([fn(left),fn(right)]);
    assert.deepEqual(a,b,"conflict");return a;
  };
  await both(async p=>{assert(number(await p.send("eth_chainId",[]))===97);return true});
  const heads=await Promise.all(pair.map(p=>header(p,"finalized")));
  const top=Math.min(...heads.map(h=>h.height));
  assert(Number.isSafeInteger(cursor)&&cursor>=0&&cursor<=top);
  assert(Number.isSafeInteger(older)&&older>=0&&older<=top);
  // Backfill uses fixed public windows. Do not send the oldest saved event height as a boundary.
  assert([512,1024,2048,4096,8192].includes(width));
  assert(width===512 || (cursor>0 && older>0 && older<=cursor));
  assert(typeof latest==="boolean" && !(older && latest));
  const from=older ? Math.max(0,older-width) : cursor && !latest ? Math.max(0,cursor-15) : Math.max(0,top-511);
  const to=older?older-1:Math.min(top,from+511);
  const tag=E.toQuantity(to);
  const query={address:T,topics:[event],fromBlock:E.toQuantity(from),toBlock:tag};
  // Match the entire public event range on two independent providers. Never
  // request wallet-specific topics. checkedEvent verifies both full receipts
  // and canonical headers again before allowing decryption.
  const primary=left.send("eth_getLogs",[query]).then(raw=>parseMoves(raw,from,to));
  // A receipt for a known hash cannot reveal events omitted by a single log source.
  const secondary=right.send("eth_getLogs",[query]).then(raw=>parseMoves(raw,from,to));
  const [end,prior,rows,other]=await Promise.all([
    both(p=>header(p,tag)),
    cursor ? both(p=>header(p,E.toQuantity(cursor))) : null,
    primary,secondary,
  ]);
  assert.deepEqual(rows,other,"conflict");
  assert(end.height===to);
  if(prior && (prior.height!==cursor || prior.hash!==previous))throw Error("reorg");
  return {from,to,top,anchor:end.hash,sources:pair.map(p=>p.operator),rows:rows.filter(x=>x.to===account||x.from===account)};
}
// Some regions of a provider drop receipts within hours and answer null.
// That source cannot confirm the payment, so another independent one is asked.
export const dropped=(reply,items,method)=>[reply].flat().some(m=>m?.result===null&&
  (items?items.find(x=>x.id===m.id)?.method:method)==="eth_getTransactionReceipt");
export async function checkedEvent(pair,account,row){
  independent(pair);
  assert(Number.isSafeInteger(row.block)&&row.block>0);
  const results=await Promise.all(pair.map(async p=>{
    const [receipt,block,head,chain]=await Promise.all([
      p.send("eth_getTransactionReceipt",[digest(row.hash)]),
      header(p,E.toQuantity(row.block)),header(p,"finalized"),p.send("eth_chainId",[])]);
    assert(number(chain)===97);
    assert(block.height===row.block && head.height>=row.block && block.hash===row.canonical);
    assert(receipt && number(receipt.status)===1 && receipt.blockHash===block.hash && receipt.transactionHash===row.hash);
    const hits=receipt.logs.filter(x=>number(x.logIndex)===row.index);
    assert(hits.length===1);
    const [entry]=parseMoves(hits,row.block,row.block);
    assert(entry.canonical===block.hash && entry.hash===row.hash && (entry.to===account||entry.from===account));
    return entry;
  }));
  assert.deepEqual(results[0],results[1],"conflict");
  return results[0];
}
// Several payments at once, with the same checks as one. One batch per operator.
export async function checkedEvents(pair,account,rows){
  independent(pair);
  assert(rows.length>0 && rows.length<=10);
  assert.equal(new Set(rows.map(x=>digest(x.hash)+":"+x.index)).size,rows.length);
  assert(rows.every(x=>Number.isSafeInteger(x.block) && x.block>0));
  const results=await parallel(pair,async node=>{
    const found=[];
    for(let start=0;start<rows.length;start+=9){
      const part=rows.slice(start,start+9),body=[];
      const add=(method,...params)=>body.push({jsonrpc:"2.0",id:body.length+1,method,params});
      add("eth_chainId");add("eth_getBlockByNumber","finalized",false);
      for(const x of part){add("eth_getTransactionReceipt",digest(x.hash));add("eth_getBlockByNumber",E.toQuantity(x.block),false);}
      const [chain,head,...data]=await batch(node,body);
      assert(number(chain)===97);
      for(const [i,x] of part.entries()){
        const [receipt,block]=data.slice(2*i,2*i+2);
        assert(number(block.number)===x.block && number(head.number)>=x.block && digest(block.hash)===x.canonical);
        assert(number(receipt.status)===1 && digest(receipt.blockHash)===x.canonical && digest(receipt.transactionHash)===x.hash);
        const hits=receipt.logs.filter(l=>number(l.logIndex)===x.index);
        assert(hits.length===1);
        const [entry]=parseMoves(hits,x.block,x.block);
        assert(entry.canonical===x.canonical && entry.hash===x.hash && (entry.to===account || entry.from===account));
        found.push(entry);
      }
    }
    return found;
  });
  assert.deepEqual(results[0],results[1],"conflict");
  return results[0];
}
// Providers drop old receipts or refuse busy Nym exits, so the next independent
// pair is asked. A source that disagrees ends the check: it is never skipped.
export async function confirmed(sources,account,rows){
  let failure;
  for(const pair of sources)try{
    return rows.length===1?[await checkedEvent(pair,account,rows[0])]:await checkedEvents(pair,account,rows);
  }catch(error){
    if(error.name==="AssertionError")throw error;
    failure=error;
  }
  throw failure;
}
// One identical bounded batch per operator. The two public finalized tips
// may advance independently. Match the saved tip and page boundary by hash.
export const deployment=143691546;
export const archiveWidths=[625,1250,2500,5000,10000,20000,40000,80000];
export async function archivePage(pair,account,cursor,previous,older,width){
  assert(cursor>=older);
  const result=await verifiedArchive(pair,cursor,previous,older,width);
  return {...result,rows:result.rows.filter(x=>x.from===account||x.to===account)};
}
export async function verifiedArchive(pair,cursor,previous,older,width){
  independent(pair);
  assert(archiveWidths.includes(width) && Number.isSafeInteger(cursor) &&
    Number.isSafeInteger(older) && cursor>=older-1 && older>deployment);
  const from=Math.max(deployment,older-width),to=older-1;
  const body=[];
  const add=(method,params)=>body.push({jsonrpc:"2.0",id:body.length+1,method,params});
  add("eth_chainId",[]);
  for(const height of ["finalized",E.toQuantity(cursor),E.toQuantity(to)])
    add("eth_getBlockByNumber",[height,false]);
  for(let start=from;start<=to;start+=5000){
    add("eth_getLogs",[{address:T,topics:[event],fromBlock:E.toQuantity(start),
      toBlock:E.toQuantity(Math.min(start+4999,to))}]);
  }
  async function read(node){
    const data=await batch(node,body);
    const [chain,head,prior,end]=data;
    assert(number(chain)===97 && number(head.number)>=cursor);
    digest(head.hash);
    assert(number(prior.number)===cursor && number(end.number)===to);
    const events=[];
    for(let i=4;i<data.length;i++){
      const q=body[i].params[0];
      if(Array.isArray(data[i]) && data[i].length>=1000)throw Error("range");
      events.push(...parseMoves(data[i],number(q.fromBlock),number(q.toBlock)));
    }
    return {top:number(head.number),verified:{prior:digest(prior.hash),end:digest(end.hash),events}};
  }
  const [a,b]=await parallel(pair,read);
  assert.deepEqual(a.verified,b.verified,"conflict");
  if(a.verified.prior!==previous)throw Error("reorg");
  return {from,to,top:Math.min(a.top,b.top),anchor:a.verified.end,sources:pair.map(p=>p.operator),
    rows:a.verified.events.sort((x,y)=>y.block-x.block||y.index-x.index)};
}

async function batch(node,body){
  const reply=await node.batch(body);
    assert(Array.isArray(reply) && reply.length===body.length);
    const seen=new Set(),data=[];
    for(const msg of reply){
      assert(msg.jsonrpc==="2.0" && Number.isInteger(msg.id) && msg.id>=1 &&
        msg.id<=body.length && !seen.has(msg.id) && !("error" in msg) && msg.result!=null);
      seen.add(msg.id); data[msg.id-1]=msg.result;
    }
  return data;
}
async function parallel(pair,read){
  const results=await Promise.allSettled(pair.map(read));
  const errors=results.filter(x=>x.status==="rejected").map(x=>x.reason);
  if(errors.length)throw errors.find(e=>e.name==="AssertionError")??errors.find(e=>e.retrySeconds)??errors[0];
  return results.map(x=>x.value);
}

// One public metadata batch and at most one public data batch per operator.
// Never send a recipient or a wallet-specific topic, even on an empty refresh.
export async function delta(pair,account,cursor,previous,width){
  independent(pair);
  assert(Number.isSafeInteger(cursor) && cursor>0 && digest(previous)===previous);
  assert([625,1250,2500,5000,10000,20000].includes(width));
  assert(width<=5000 || pair[1].operator==="pinax");
  const call=(id,method,...params)=>({jsonrpc:"2.0",id,method,params});
  const block=(id,height)=>call(id,"eth_getBlockByNumber",height,false);
  const metadata=[call(1,"eth_chainId"),block(2,"finalized"),block(3,E.toQuantity(cursor))];
  const heads=await parallel(pair,async node=>{
    const [chain,head,prior]=await batch(node,metadata);
    const top=number(head.number);
    assert(number(chain)===97 && top>=cursor && number(prior.number)===cursor);
    const hash=digest(head.hash),anchor=digest(prior.hash);
    if(top===cursor)assert.equal(hash,anchor);
    return {top,hash,anchor};
  });
  const [a,b]=heads;
  assert.equal(a.anchor,b.anchor,"conflict");
  if(a.top===b.top)assert.equal(a.hash,b.hash,"conflict");
  if(a.anchor!==previous)throw Error("reorg");
  const top=Math.min(a.top,b.top),sources=pair.map(n=>n.operator);
  if(cursor===top)return {from:cursor,to:cursor,top,anchor:previous,unchanged:true,sources,rows:[]};
  const from=cursor+1,to=Math.min(cursor+width,top),tag=E.toQuantity(to);
  // A finalized head already supplies that operator's exact end hash.
  // Only the faster operator needs another header when finality differs.
  const [left,right]=await parallel(pair,async (node,i)=>{
    const known=heads[i].top===to;
    const data=known?[]:[block(1,tag)];
    for(let start=from;start<=to;start+=5000){
      const query={address:T,topics:[event],fromBlock:E.toQuantity(start),
        toBlock:E.toQuantity(Math.min(start+4999,to))};
      data.push(call(data.length+1,"eth_getLogs",query));
    }
    const result=await batch(node,data);
    const end=known?{number:tag,hash:heads[i].hash}:result[0];
    assert(number(end.number)===to);
    const anchor=digest(end.hash);
    for(const head of heads)if(head.top===to)assert.equal(head.hash,anchor,"conflict");
    const rows=[];
    for(let j=known?0:1;j<data.length;j++){
      const filter=data[j].params[0],logs=result[j];
      if(Array.isArray(logs) && logs.length>=1000)throw Error("range");
      rows.push(...parseMoves(logs,number(filter.fromBlock),number(filter.toBlock)));
    }
    assert(rows.every(x=>x.block!==to || x.canonical===anchor));
    return {anchor,rows};
  });
  assert.deepEqual(left,right,"conflict");
  return {from,to,top,anchor:left.anchor,sources,rows:left.rows.filter(x=>x.to===account||x.from===account)};
}
