import {zamaCalls,tokenEvent} from "./zama-calls.mjs";
import assert from "node:assert/strict";
import {ethers as E} from "ethers";
import * as X from "./common.mjs";
import {initCode,impl,factory} from "./factory.mjs";
import {selfPaid,price,settlementLimit,feeMode} from "./bundler.mjs";
import {parseUnits,recipient,cap} from "./rules.mjs";
import {proveCalls,checkProof} from "./prove.mjs";

import {ownerToken} from "./owner-deployment.mjs";
export function wrapperFor(r){
 if(r.ownerOnly!==undefined && typeof r.ownerOnly!=="boolean")throw Error("changed");
 if(r.ownerOnly&&!["shield","unshield","finalize"].includes(r.kind))throw Error("changed");
 return r.ownerOnly?ownerToken:X.T;
}
export const registry="0x84c5B9669b1BA109D31096c64AFEF1473Ac4Db43";
export const wrapperImpl="0xc2200ccdb8900a7678f0223528536332c2496795";
export const slot=E.toBeHex(BigInt(E.id("eip1967.proxy.implementation"))-1n,32);
export const wrapper=new E.Interface([
 "function paused() view returns(bool)",
 "function rate() view returns(uint256)",
 "function underlying() view returns(address)",
 "function unwrapRequester(bytes32) view returns(address)",
 "function unwrapAmount(bytes32) view returns(bytes32)",
 "function wrap(address,uint256) returns(bytes32)",
 "function unwrap(address,address,bytes32,bytes) returns(bytes32)",
 "function finalizeUnwrap(bytes32,uint64,bytes)",
 "event Wrap(address indexed to,uint256 roundedAmount,bytes32 encryptedWrappedAmount)",
 "event UnwrapRequested(address indexed receiver,bytes32 indexed unwrapRequestId,bytes32 amount)",
 "event UnwrapFinalized(address indexed receiver,bytes32 indexed unwrapRequestId,bytes32 encryptedAmount,uint64 cleartextAmount)"
]);
// Anyone may create this test token. The wallet asks for one fixed amount.
export const TEST_UNITS="100000000";
export const usd=new E.Interface([...X.pubABI,"function transfer(address,uint256) returns(bool)"]);
export function quantity(kind,raw){
 if(kind!=="bnb")return parseUnits(raw);
 if(typeof raw!=="string" || !/^(0|[1-9][0-9]{0,19})(\.\d{1,18})?$/.test(raw))throw Error("amount");
 const n=E.parseEther(raw);
 if(n<=0n||n>=(1n<<128n))throw Error("amount");
 return String(n);
}
export function destination(raw,sender){
 const a=recipient(raw,sender);
 if(BigInt(a)<=65535n || [X.U,X.T,ownerToken,X.ACL,X.EP,registry,wrapperImpl,impl,factory].some(x=>x.toLowerCase()===a.toLowerCase()))throw Error("recipient");
 return a;
}
export const assetCap=r=>feeMode(r)==="settlement"?String(price*settlementLimit):cap;
export function assetOperation(r,owner){
 assert(r.chain===97&&r.cap===assetCap(r)&&typeof r.active==="boolean"&&/^\d+$/.test(r.nonce)&&(r.active||r.nonce==="0"));
 const {sender,units,to,kind}=r;
 const seal=calls=>{
  const data=new E.Interface(X.walletABI).encodeFunctionData("execute",[X.mode,E.AbiCoder.defaultAbiCoder().encode([X.batch],[calls])]);
  return selfPaid({...X.unsigned(sender,data),nonce:r.nonce,initCode:initCode(owner,r.active)},feeMode(r));
 };
 if(kind==="prove"){
  assert(r.active&&to===sender&&units==="0"&&r.ownerOnly===undefined);
  return seal(proveCalls(r));
 }
 assert(/^[1-9]\d*$/.test(units) && BigInt(units)< (kind==="bnb"?1n<<128n:1n<<64n));
 const token=wrapperFor(r);
 const calls=[];
 const add=(target,data,value=0n)=>calls.push([target,value,data]);
 if(kind==="bnb"||kind==="usd")assert.equal(destination(to,sender),to);
 else assert.equal(to,sender);
 switch(kind){
  case "bnb":add(to,"0x",BigInt(units));break;
  case "usd":add(X.U,usd.encodeFunctionData("transfer",[to,units]));break;
  case "fund":
   assert.equal(units,TEST_UNITS);
   add(X.U,usd.encodeFunctionData("mint",[sender,units]));
   // falls through: the new tokens become private in the same step
  case "shield":
   add(X.U,zamaCalls.approve(X.U,token,units));
   add(token,zamaCalls.wrap(token,sender,units));break;
  case "unshield":case "finalize":{
   assert(r.active&&E.isHexString(r.handle,32)&&r.handle!==E.ZeroHash&&E.dataLength(r.proof)>0&&E.dataLength(r.proof)<=16384);
   add(token,kind==="unshield"?zamaCalls.unwrap(token,sender,r.handle,r.proof):
      zamaCalls.finalize(token,r.handle,units,r.proof));
   break;
  }
  default:throw Error("changed");
 }
 return seal(calls);
}
export function checkReserve(r,funds){
 const fee=BigInt(assetCap(r))*(r.kind==="unshield"?2n:1n);
 if(funds.total<fee)throw Error("gasReserve");
 if(r.kind==="bnb" && BigInt(r.units)>funds.native-(fee>funds.deposit?fee-funds.deposit:0n))throw Error("funds");
}
function events(logs,abi,token,event){
 return logs.filter(l=>l.address===token&&l.topics[0]===abi.getEvent(event).topicHash).map(l=>event==="Transfer"?abi.parseLog(l).args:tokenEvent(event,l));
}
export function findRequest(logs,account,handle,token=X.T){
 const requests=events(logs,wrapper,token,"UnwrapRequested").filter(r=>r.receiver===account&&(!handle||r.unwrapRequestId===handle));
 assert.equal(requests.length,1);
 const x=requests[0];
 assert(x.encryptedAmount===x.unwrapRequestId&&x.encryptedAmount!==E.ZeroHash);
 const burns=events(logs,new E.Interface(X.tokenABI),token,"ConfidentialTransfer");
 assert.equal(burns.filter(y=>y.from===account&&y.to===E.ZeroAddress&&y.encryptedAmount===x.encryptedAmount).length,1);
 return x.encryptedAmount;
}
// A third party may finalize multiple requests in one transaction.
export function finalizedAmount(logs,sender,handle,token=X.T){
 const rows=events(logs,wrapper,token,"UnwrapFinalized").filter(e=>e.unwrapRequestId===handle);
 assert.equal(rows.length,1);
 const [row]=rows;
 assert(row.receiver===sender&&row.encryptedAmount===handle);
 const payments=events(logs,usd,X.U,"Transfer").filter(e=>e.from===token&&e.to===sender&&e.value===row.cleartextAmount);
 assert(payments.length>0);
 return String(row.cleartextAmount);
}
export function checkAssetLogs(logs,j){
 if(j.kind==="prove")return checkProof(logs,j);
 const token=wrapperFor(j),amount=BigInt(j.units);
 const transfers=events(logs,usd,X.U,"Transfer");
 const moves=events(logs,new E.Interface(X.tokenABI),token,"ConfidentialTransfer");
 function payment(from,to){
  assert.equal(transfers.length,1);
  assert(transfers[0].from===from&&transfers[0].to===to&&transfers[0].value===amount);
 }
 if(j.kind==="shield"||j.kind==="fund"){
  if(j.kind==="fund"){
   const made=transfers.shift();
   assert(made&&made.from===E.ZeroAddress&&made.to===j.sender&&made.value===amount);
  }
  payment(j.sender,token);
  const wr=events(logs,wrapper,token,"Wrap");
  assert(wr.length===1&&wr[0].to===j.sender&&wr[0].roundedAmount===amount);
  assert(moves.length===1&&moves[0].from===E.ZeroAddress&&moves[0].to===j.sender&&moves[0].encryptedAmount===wr[0].encryptedWrappedAmount);
 }else if(j.kind==="unshield"){
  assert(!transfers.length&&moves.length===1);
  return {requestId:findRequest(logs,j.sender,undefined,token)};
 }else if(j.kind==="finalize"){
  payment(token,j.sender);
  const rows=events(logs,wrapper,token,"UnwrapFinalized");
  assert(rows.length===1 && rows[0].receiver===j.sender&&rows[0].unwrapRequestId===j.handle&&rows[0].encryptedAmount===j.handle&&rows[0].cleartextAmount===amount);
 }else if(j.kind==="usd")payment(j.sender,j.to);
 else assert(j.kind==="bnb"&&!transfers.length&&!moves.length);
 return {};
}
