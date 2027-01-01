// Local mock of the RPCs, the history nodes and the bundler. No sockets. Provider
// limits follow what the public endpoints answered on 2026-12-31: both write
// providers refuse eth_getLogs, and each history node caps the block range. Drives the REAL entry.mjs
// (engine, network, bundler, asset-live, private-journal) over its own IPC protocol.
import {fork} from "node:child_process";
import {createInterface} from "node:readline";

import fs from "node:fs";
import os from "node:os";
import path from "node:path";

import {ethers as E} from "ethers";
import {ml_dsa65 as pq} from "@noble/post-quantum/ml-dsa.js";
import * as X from "./common.mjs";
import * as F from "./factory.mjs";
import {RPC} from "./policy.mjs";
import {registry,wrapperImpl} from "./assets.mjs";
const registryImpl="0x611a232746b0fe918f11cb25864d26b18800204c";
export {E,X};
const epHash="0x9bb19c12079ada979da5294aa219ee5a12a2ce797272b14344e38302a2835a98",implHash="0x238818d9d8ab2447f1885cdf66526499929e647658deb248b102b522f332a78d";
export function wallet(){
  const seed=new Uint8Array(E.randomBytes(32)); // throwaway key, never written anywhere
  const {secretKey,publicKey}=pq.keygen(seed);
  const owner=E.keccak256(publicKey);
  const address=E.getCreate2Address(F.factory,E.ZeroHash,E.keccak256("0x61004d3d81600a3d39f3363d3d373d3d3d363d73"+F.impl.slice(2)+"5af43d82803e903d91602b57fd5bf3"+owner.slice(2)));
  return {address,owner,publicKey:E.hexlify(publicKey),sign:d=>E.hexlify(pq.sign(E.getBytes(d),secretKey))};
}
const u=n=>E.toBeHex(n,32), ad=a=>E.zeroPadValue(a,32);
export class Chain{
  constructor(w,o={}){Object.assign(this,{w,primary:RPC[1],active:true,nonce:5n,block:1000,native:10n**16n,deposit:10n**15n,seen:[],sent:[],mined:null,lieNonce:null,failSim:false,innerSuccess:true,later:0,finalLag:0},o);}
  code(a){return a.toLowerCase()===this.w.address.toLowerCase()?(this.active?"0x363d3d373d3d3d363d73"+F.impl.slice(2).toLowerCase()+"5af43d82803e903d91602b57fd5bf3"+this.w.owner.slice(2):"0x"):(this.contracts??[]).includes(a.toLowerCase())?"0x60006000fd":"0x";}
  call(host,c){
    const data=c.data??c.input, sel=data.slice(0,10), to=c.to?.toLowerCase();
    if(!to){ // code fingerprints of the public contracts, pinned in asset-live.mjs
      const pair=this.permits&&/^0x73(.{40})3f60005273(.{40})3f60205260406000f3$/.exec(data),codes={
        [X.T]:"0x4dd1ec8423d73471628d29a7581964d9133e1b2ba7922f242d2a7466fc61af83",[X.U]:"0x30c5c5fee30da7c6725cffb2af65daaa880f21c0cb60d62ad7d8e34ad714ae45",
        [registry]:"0xeaf4f83594315ed385f73c8af34a4946c9afc5eca1c74cac16ad29c6b64a2b48",[registryImpl]:"0x920850b2587f7f8671247c2989a325c68eef1f72b921736f3b7a968f1fce429b",
        [wrapperImpl]:"0x6d98842582269352d60edda8eb3537701b4efbbfcbbab4b4081e454d0a1908be"};
      const known=Object.fromEntries(Object.entries(codes).map(([a,h])=>[a.slice(2).toLowerCase(),h]));
      if(pair&&known[pair[1]]&&known[pair[2]])return known[pair[1]]+known[pair[2]].slice(2);
      return epHash+implHash.slice(2);
    }
    const id=s=>E.id(s).slice(0,10);
    if(sel===id("predict(bytes32)"))return ad(this.w.address);
    if(sel===id("implementation()"))return ad(F.impl);
    if(sel===id("ownerKeyHash()"))return this.w.owner;
    if(sel===id("entryPoint()"))return ad(X.EP);
    if(sel===id("getNonce()"))return u(this.lieNonce!==null&&host.includes("bnbchain")?this.lieNonce:this.nonce);
    if(sel===id("confidentialBalanceOf(address)"))return this.handle??E.ZeroHash;
    if(this.permits){ // public Zama contracts, as they answered on 2027-01-01
      const text=s=>E.AbiCoder.defaultAbiCoder().encode(["string"],[s]),version={"0x9adac873ae2f737af011f0778305cff0b220ac36":"ACL v0.5.0","0x1f7cad0c05fded5f988683adfdb4f242b310cdcb":"KMSVerifier v0.4.0",
        "0xdd378841f0125656b97818d9d371e1027df4c424":"InputVerifier v0.2.0","0xc320dd3d4e15d8e4c20dff42fe09aa936a88b3ed":"ProtocolConfig v0.2.0"}[to];
      if(sel===id("getVersion()")&&version)return text(version);
      if(sel===id("getCurrentKmsContextAndEpoch()"))return "0x07"+"00".repeat(30)+"01"+"08"+"00".repeat(30)+"01";
      if(sel===id("getContextSignersAndThresholdFromExtraData(bytes)"))return E.AbiCoder.defaultAbiCoder().encode(["address[]","uint256"],[Array.from({length:13},(_,i)=>E.toBeHex(i+1,20)),7]);
      if(sel===id("rate()"))return u(1);
      if(sel===id("paused()"))return u(0);
      if(sel===id("underlying()"))return ad(X.U);
      if(sel===id("getConfidentialTokenAddress(address)"))return u(1)+ad(X.T).slice(2);
      if(sel==="0x1626ba7e")return sel+"00".repeat(28);
      if(sel===id("persistAllowed(bytes32,address)"))return u(1);
    }
    if(sel===id("balanceOf(address)"))return u(to===X.EP.toLowerCase()?this.deposit:10n**12n);
    if(sel===new E.Interface(X.epABI).getFunction("getUserOpHash").selector){
      const [op]=new E.Interface(X.epABI).decodeFunctionData("getUserOpHash",data);
      return X.digest({sender:op.sender,nonce:op.nonce,initCode:op.initCode,callData:op.callData,accountGasLimits:op.accountGasLimits,preVerificationGas:op.preVerificationGas,gasFees:op.gasFees,paymasterAndData:op.paymasterAndData});
    }
    if(sel===new E.Interface(X.epABI).getFunction("handleOps").selector){
      const [ops]=new E.Interface(X.epABI).decodeFunctionData("handleOps",data);
      this.sent.push({host,nonce:ops[0].nonce,signed:E.dataLength(ops[0].signature)});
      if(this.failSim)throw Error("sim");
      if(ops[0].nonce!==this.nonce)throw Error("AA25 invalid account nonce");
      return "0x"; // same as mainline: outer call is fine even if the inner call reverts
    }
    if(sel===id("execute(bytes32,bytes)")){ // unsigned preflight: caller must be EntryPoint
      if(c.from?.toLowerCase()!==X.EP.toLowerCase())throw Error("unauthorized");
      this.preflights=(this.preflights??0)+1;
      if(this.rejects)throw Error("recipient rejected");
      return "0x";
    }
    throw Error("unmocked call "+sel+" "+to);
  }
  receipt(){
    const m=this.mined; if(!m)return null;
    const ep=new E.Interface(X.epABI), bh=E.id("block"), th=E.id("tx");
    const ev=ep.encodeEventLog("UserOperationEvent",[m.digest,this.w.address,E.ZeroAddress,m.nonce,m.success,500000n*m.price,500000n]);
    const mk=(l,i)=>({...l,address:X.EP,blockNumber:"0x400",blockHash:bh,transactionHash:th,transactionIndex:"0x0",logIndex:E.toQuantity(i),removed:false});
    const bloom="0x"+"0".repeat(512);
    return {transactionHash:th,blockHash:bh,blockNumber:"0x400",transactionIndex:"0x0",from:"0x"+"11".repeat(20),to:m.via??X.EP,contractAddress:null,logsBloom:bloom,cumulativeGasUsed:"0xdbba0",gasUsed:"0xdbba0",effectiveGasPrice:"0x5f5e100",status:"0x1",type:"0x0",
      logs:[...(m.created?[{...mk({topics:[E.id("Created(address,bytes32)"),ad(this.w.address),this.w.owner],data:"0x"},0),address:F.factory}]:[]),mk({topics:[E.id("BeforeExecution()")],data:"0x"},1),mk({topics:ev.topics,data:ev.data},2)]};
  }
  mine(op){
    const d=op.digest; this.mined={digest:d,price:op.price??100000000n,nonce:this.nonce,success:this.innerSuccess,via:this.via,created:!this.active}; this.nonce++; this.active=true;
  }
  tip(){return this.mined?0x401+this.later:0x3ff;}
  logs(host,[f]){
    const span=Number(BigInt(f.toBlock)-BigInt(f.fromBlock)),cap={"chapel.rpc.pinax.network":50000,"bsc-testnet-rpc.publicnode.com":10000,"bsc-prebsc-dataseed.bnbchain.org":5000}[host];
    (this.lookups??=[]).push({host,span,topics:f.topics});
    if(!cap||span>=cap)throw Error("limit exceeded");
    if(this.historyDown)throw Error("history unavailable");
    if(!this.mined||Number(f.fromBlock)>0x400||Number(f.toBlock)<0x400)return [];
    const log=this.receipt().logs.at(-1);
    if(!f.topics.every((x,i)=>!x||x.toLowerCase()===log.topics[i].toLowerCase()))return [];
    return [this.historyLies?{...log,transactionHash:E.id("another transaction")}:log];
  }
  rpc(host,m,params){
    this.seen.push(m);
    switch(m){
      case "eth_chainId":return "0x61";
      case "eth_getCode":return this.lieCode&&host!==this.primary?"0x6000":this.code(params[0]);
      case "eth_getStorageAt":if(this.permits)return ad(params[0].toLowerCase()===registry.toLowerCase()?registryImpl:wrapperImpl);break;
      case "eth_getBalance":return E.toQuantity(this.native);
      case "eth_gasPrice":return "0x5f5e100";
      case "eth_blockNumber":return E.toQuantity(this.tip());
      case "eth_getBlockByNumber":{const n=params[0]==="finalized"?this.tip()-this.finalLag:Number(params[0]);return {number:E.toQuantity(n),hash:n===0x400?E.id("block"):E.id("block"+n)};}
      case "eth_call":return this.call(host,params[0]);
      case "eth_getTransactionReceipt":return params[0]===E.id("tx")?this.receipt():null;
      case "eth_getLogs":return this.logs(host,params);
      case "eth_supportedEntryPoints":return [X.EP];
      case "eth_getUserOperationReceipt":return !this.forgets&&this.mined&&this.mined.digest===params[0]?{userOpHash:this.mined.digest,receipt:{transactionHash:E.id("tx")}}:null;
      case "eth_sendUserOperation":{const o=params[0];this.bundled=(this.bundled??0)+1;(this.prices??=[]).push(BigInt(o.maxFeePerGas));if(this.rejectSend){this.held=this.lastDigest;throw Error("AA21");}(this.digests??=[]).push(this.lastDigest);if(this.mined)return this.lastDigest;this.mine({digest:this.lastDigest,price:this.prices.at(-1)});return this.lastDigest;}
    }
    throw Error("unmocked "+m);
  }
}
export function start(chain,dir){
  const w=chain.w;
  const child=fork(import.meta.dirname+"/entry.mjs",[dir],{execArgv:["--permission","--allow-worker","--allow-fs-read=*","--allow-fs-write="+dir+"/*"],cwd:import.meta.dirname,env:{PATH:process.env.PATH,NODE_NO_WARNINGS:"1"},stdio:["pipe","pipe",process.env.V?"inherit":"ignore","ipc"]});
  // A test may stop the engine while a slow answer is on its way to it.
  const reply=m=>child.connected&&child.send(m,()=>{});
  child.on("message",q=>{
    const host=new URL(q.url).hostname;
    // The relayer is not simulated. Its public key list is only a warm-up here.
    if(!q.body)return reply({id:q.id,status:503,headers:{},data:""});
    const body=JSON.parse(q.body);
    if(body.method==="eth_sendUserOperation"&&chain.dropSend>0){chain.dropSend--;chain.dropped=(chain.dropped??0)+1;if(chain.deliver)chain.rpc(host,body.method,body.params);return reply({id:q.id,failed:true});}
    const one=b=>{try{return {jsonrpc:"2.0",id:b.id,result:chain.rpc(host,b.method,b.params)}}catch(e){if(process.env.V)console.error("mock:",e.message);return {jsonrpc:"2.0",id:b.id,error:{code:3,message:"execution reverted: "+e.message}}}};
    const out=Array.isArray(body)?body.map(one):one(body);
    setTimeout(()=>{
      if(!child.connected)return;
      (chain.order??=[]).push(host);
      reply({id:q.id,status:200,headers:{"content-type":"application/json"},data:Buffer.from(JSON.stringify(out)).toString("base64")});
    },chain.slow&&host!==chain.primary?chain.slow:0);
  });
  let pend; const steps=[];
  createInterface({input:child.stdout}).on("line",l=>{
    const e=JSON.parse(l);
    if(e.step)steps.push(e.step);
    if(e.challenge){(chain.order??=[]).push("sign "+e.challenge);chain.lastDigest=e.digest;child.stdin.write(JSON.stringify({signature:w.sign(e.digest)})+"\n");return;}
    if("answer" in e||"failure" in e)pend?.(e);
    if(process.env.V&&e.error)console.error("engine",e);
  });
  const key=E.hexlify(E.randomBytes(32)).slice(2);
  let k=key;
  return {steps,key:x=>{k=x},getKey:()=>k,run:t=>new Promise(r=>{pend=e=>{pend=null;r("failure" in e?{failure:e.failure}:e.answer)};child.stdin.write(JSON.stringify({...t,address:w.address,publicKey:w.publicKey,journalKey:k})+"\n")}),stop:()=>child.kill()};
}
const made=[];
process.on("exit",()=>{for(const d of made)try{fs.rmSync(d,{recursive:true,force:true})}catch{}});
export const tmp=()=>{const d=fs.mkdtempSync(path.join(os.tmpdir(),"qw-test-"));made.push(d);return d};
