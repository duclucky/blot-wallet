import {earlyInclusion} from "./inclusion.mjs";
import {paymaster,operator} from "./sponsorship.mjs";
import {auditSponsored,float} from "./sponsored.mjs";
import { codeHashCall, checkCodeHashes } from "./codehash.mjs";
import { inCanonicalBlock, blockReceipt } from "./canonical.mjs";
import fs from "node:fs";
import { writeOnce } from "./journal.mjs";
import assert from "node:assert/strict";
import { E, X, p, q, ct, ep, d, reader, sdkFor, scanNodes, bulkNodes } from "./runtime.mjs";
import { factory, fa, impl, price } from "./rules.mjs";
import { route, emit } from "./link.mjs";
import { RPC } from "./policy.mjs";
import { resolve, sep } from "node:path";
const root = resolve(process.argv[2]) + sep;
import {storage} from "./private-journal.mjs";
let safe;
export function protect(key,account){safe??=storage(key,account)}
const legacy=k=>root+k+".json";
export const file=k=>safe?legacy(safe.convert(k)):legacy(k);
// Asset intents never had a plaintext format. Reject a forged plaintext receipt.
// Other plaintext records come from versions before the encrypted journal. Only
// a closed pair is still read, so a planted file cannot leave a payment pending.
const legacyAllowed=k=>!k.startsWith("asset-");
const closed=k=>{const base=k.replace(/-receipt$/,"");return fs.existsSync(legacy(base))&&fs.existsSync(legacy(base+"-receipt"))};
const plain=k=>legacyAllowed(k)&&(safe?closed(k):fs.existsSync(legacy(k)));
export const has=k=>fs.existsSync(file(k)) || plain(k);
export function load(k){
  if(safe && fs.existsSync(file(k)))return safe.decode(k,JSON.parse(fs.readFileSync(file(k))));
  assert(plain(k));
  return JSON.parse(fs.readFileSync(legacy(k)));
}
export function seal(k, v) {
  assert(safe || legacyAllowed(k));
  writeOnce(file(k),safe?safe.encode(k,v):v);
}
export function record(k, v) {
  if (has(k)) assert.deepEqual(load(k), v);
  else seal(k, v);
}
export const factoryContract = new E.Contract(factory, fa, p);
export async function checkChains() {
  const ids=await Promise.all([p,q].map(provider=>provider.send("eth_chainId",[])));
  if(!ids.every(id=>BigInt(id)===97n)) throw Error("conflict");
}
export async function infrastructure() {
  const hashes = codeHashCall(X.EP, impl);
  const [left, right, configured] = await Promise.all([
    p.send("eth_call", [hashes, "latest"]),
    q.send("eth_call", [hashes, "latest"]),
    factoryContract.implementation(),
  ]);
  for (const result of [left, right]) checkCodeHashes(result,d.epCodeHash,d.implCodeHash);
  assert.equal(configured, impl);
}
let encryptor, ready;
export function preparePublicKey() {
  // The check on Ethereum starts a little later. Open its connection now.
  if (!ready) void reader.getChainId().catch(() => {});
  encryptor ??= sdkFor();
  return ready ??= encryptor.relayer.fetchFheEncryptionKeyBytes()
    .then(()=>{emit({step:"public-key-ready"});return true;})
    .catch(err=>{ready=undefined;throw err;});
}
export async function encrypt(sender, n, contract=X.T) {
  await preparePublicKey();
  emit({step:"encrypt-start"});
  const {
    encryptedValues: [h],
    inputProof,
  } = await encryptor.encrypt({
    values: [{ type: "euint64", value: BigInt(n) }],
    contractAddress: contract,
    userAddress: sender,
  });
  assert.equal(h.length, 66);
  assert(inputProof.length > 2);
  emit({step:"proof-done"});
  return [h, inputProof];
}
import {checkAssetLogs,checkReserve} from "./assets.mjs";
import {verifyWithdrawal} from "./credit.mjs";
import {locate,byDigest,bySender} from "./locate.mjs";
import {feeMode,available,rpc,rpcOp,walletFunds,operationLogs,checkBudget,selfPaid} from "./bundler.mjs";
import {initCode} from "./factory.mjs";
export async function submitOp(mark,key,op,meta,prime){
  const digest=X.digest(op);
  assert(!has(key) && digest===meta.digest && op.sender===meta.sender && E.dataLength(op.signature)===5261);
  const params=[rpcOp(op,feeMode(meta)),X.EP];
  const [funds,block,hash]=await Promise.all([walletFunds([p,q],op.sender),p.getBlockNumber(),
    ep.getUserOpHash({...op,signature:"0x"}),available(route)]);
  assert.equal(hash,digest);
  checkBudget(funds,meta);
  if(meta.kind)checkReserve(meta,funds);
  mark("preflight");
  await preflight(op,meta);
  // No RPC receives the signed operation. Persist its id, then release it to
  // the bundler only. A failure above leaves no marker and nothing to reconcile.
  seal(key,{...meta,bundled:true,blockStart:block,hash:digest});
  const ack=broadcast(mark,params,digest);
  if(meta.kind==="unshield"&&meta.priority===true&&meta.automatic===true&&meta.ownerOnly===false){
    const j={...load(key),key};
    assert(j.digest===digest && j.bundled);
    return earlyInclusion(ack,null,()=>bundlerHint(j),
      hash=>resolveBundle(j,mark,hash,prime),mark);
  }
  await ack;
}
// Unsigned checks on both providers. One RPC must not choose the nonce: a
// signature for a future nonce would stay executable after the review expired.
async function preflight(op,meta){
  if(op.initCode!=="0x")return;
  const nonces=await Promise.all([p,q].map(v=>new E.Contract(op.sender,X.walletABI,v).getNonce()));
  if(nonces.some(n=>n!==BigInt(op.nonce)))throw Error("conflict");
  // handleOps succeeds even when the inner call reverts. Run a plain transfer
  // or a proof from EntryPoint, as execution will. FHE inputs are left to the receipt check.
  if(!["bnb","usd","prove"].includes(meta.kind))return;
  const call={from:X.EP,to:op.sender,data:op.callData,gasLimit:1550000n};
  const runs=await Promise.allSettled([p,q].map(v=>v.call(call)));
  if(runs.some(r=>r.status==="rejected"&&r.reason?.code==="CALL_EXCEPTION"))throw Error("rejected");
  for(const r of runs)if(r.status==="rejected")throw r.reason;
  assert(runs.every(r=>r.value==="0x"));
}
// Activation moves no assets and its digest is fixed by the owner key. Sending
// the same operation again cannot execute twice, so an interrupted one can resume.
export async function resumeActivation(mark,key,op){
  const j=load(key),digest=X.digest(op);
  assert(j.activation&&j.bundled&&j.digest===digest&&j.sender===op.sender&&!has(key+"-receipt"));
  assert(E.dataLength(op.signature)===5261);
  const [funds]=await Promise.all([walletFunds([p,q],op.sender),available(route)]);
  checkBudget(funds,j);
  await broadcast(mark,[rpcOp(op,feeMode(j)),X.EP],digest);
}
// A pending operation can be ended without guessing whether it was delivered.
// A no-op signed for the same nonce lets EntryPoint execute one of the two, never
// both. The original always wins if either provider already shows it.
export function cancelOperation(j,active){
  const data=new E.Interface(X.walletABI).encodeFunctionData("ownerKeyHash");
  return selfPaid({...X.unsigned(j.sender,data),nonce:j.nonce,initCode:initCode(j.owner,active)},"cancel");
}
async function closeCancelled(j,key,mark){
  const r=await resolveBundle({...load(key+"-cancel"),key:key+"-cancel"},mark);
  record(key+"-receipt",{hash:r.hash,block:r.block,digest:j.digest,fee:r.fee,gas:r.gas,
    kind:"failed",failed:true,cancelled:true,to:j.to??j.sender,...(j.units?{units:j.units}:{})});
  mark("cancelled");
  throw Error("cancelled");
}
// Another client of the same wallet used this nonce. A history node may name the
// transaction, but both providers must hold a final receipt with the event that
// proves it. An empty log answer is never evidence.
async function closeSuperseded(j,key){
  const uses=(await locate(historyNodes,await p.getBlockNumber(),j.blockStart,bySender(j.sender))
    .catch(()=>{throw Error("pending")})).filter(e=>e.sender===j.sender&&e.nonce===BigInt(j.nonce));
  if(uses.length!==1||uses[0].digest===j.digest)throw Error("pending");
  const [a,b]=await Promise.all([p,q].map(v=>v.getTransactionReceipt(uses[0].hash)));
  if(!a||!b)throw Error("pending");
  const proof=[a,b].map(r=>{
    const [e,...more]=X.events(r,ep,"UserOperationEvent").filter(e=>e.sender===j.sender&&e.nonce===BigInt(j.nonce));
    if(!e||more.length||r.status!==1||e.userOpHash===j.digest)throw Error("conflict");
    return r.hash+r.blockHash+e.userOpHash;
  });
  if(proof[0]!==proof[1])throw Error("conflict");
  await settled(a);
  record(key+"-receipt",{hash:null,block:null,digest:j.digest,fee:"0",gas:"0",
    kind:"failed",failed:true,superseded:true,to:j.to??j.sender,...(j.units?{units:j.units}:{})});
  throw Error("superseded");
}
export async function release(key,mark,sign){
  const j=load(key);
  assert(j.bundled&&!has(key+"-receipt"));
  try{return {...await receipt(key,mark),settled:true};}
  catch(e){
    if(e.message==="cancelled")return {cancelled:true,fee:load(key+"-receipt").fee};
    if(e.message!=="pending")throw e;
  }
  const states=await Promise.all([p,q].map(async v=>{
    const code=await v.getCode(j.sender);
    return {active:code!=="0x",nonce:code==="0x"?0n:await new E.Contract(j.sender,X.walletABI,v).getNonce()};
  }));
  if(states[0].active!==states[1].active||states[0].nonce!==states[1].nonce)throw Error("conflict");
  const [{active,nonce}]=states;
  if(nonce>BigInt(j.nonce))return closeSuperseded(j,key);
  if(nonce<BigInt(j.nonce))throw Error("conflict");
  const op=cancelOperation(j,active),digest=X.digest(op),name=key+"-cancel";
  const meta={sender:j.sender,owner:j.owner,nonce:j.nonce,active,activation:true,cancels:j.digest,digest};
  if(has(name))assert.equal(load(name).digest,digest,"changed");
  const [funds,block,onchain]=await Promise.all([walletFunds([p,q],j.sender),p.getBlockNumber(),
    ep.getUserOpHash(op),available(route)]);
  assert.equal(onchain,digest);
  checkBudget(funds,meta);
  op.signature=await sign(digest,{nonce:j.nonce,active});
  assert.equal(E.dataLength(op.signature),5261);
  if(!has(name))seal(name,{...meta,bundled:true,blockStart:block,hash:digest});
  await broadcast(mark,[rpcOp(op,"cancel"),X.EP],digest);
  try{return {...await receipt(key,mark),settled:true};}
  catch(e){
    if(e.message==="cancelled")return {cancelled:true,fee:load(key+"-receipt").fee};
    throw e;
  }
}
// A priority check is created only inside the engine. No signed payload goes
// to a provider for simulation. Seal it before releasing it to the bundler.
export async function submitPriority(mark,key,op,meta,check){
  assert(!has(key)&&meta.kind==="finalize"&&meta.ownerOnly===false&&meta.priority===true);
  assert(meta.active&&meta.to===op.sender&&op.sender===meta.sender&&op.initCode==="0x");
  assert(meta.digest===X.digest(op)&&check.digest===meta.digest&&E.dataLength(op.signature)===5261);
  assert(check.block>0&&performance.now()-check.at<=5000,"expired");
  checkBudget(check.funds,meta);
  checkReserve(meta,check.funds);
  const params=[rpcOp(op),X.EP];
  seal(key,{...meta,bundled:true,blockStart:check.block,hash:meta.digest});
  await broadcast(mark,params,meta.digest);
}
// The bytes never change between attempts: same nonce, same digest, at most one
// execution. Repeat only a lost transport, inside the approval that produced it.
async function broadcast(mark,params,digest,pause=ms=>new Promise(r=>setTimeout(r,ms))){
  const until=Date.now()+90000;
  for(let attempt=0;;attempt++){
    mark(attempt?"broadcast-again":"broadcast");
    try{assert.equal(await rpc(route,"eth_sendUserOperation",params),digest);return;}
    catch(e){
      mark("ack-unknown");
      if(e.code){emit({error:"bundler",code:e.code});return;}
      if(attempt>=2||Date.now()>=until)return;
    }
    await pause(1500);
  }
}
async function bundlerHint(j){
  const res=await rpc(route,"eth_getUserOperationReceipt",[j.digest]);
  if(res?.userOpHash===j.digest)return res.receipt?.transactionHash;
}
const historyNodes=[bulkNodes[1],...scanNodes];
async function logHint(j){
  const found=await locate(historyNodes,await p.getBlockNumber(),j.blockStart,byDigest(j.digest));
  if(found.length===1)return found[0].hash;
}
// Close a record only on a block both providers call final and still hold.
async function settled(r){
  for(let i=0;i<8;i++){
    if(i)await new Promise(done=>setTimeout(done,700));
    const views=await Promise.all([p,q].map(v=>Promise.all([["finalized",false],[E.toQuantity(r.blockNumber),false]]
      .map(params=>v.send("eth_getBlockByNumber",params)))));
    if(views.some(([,block])=>block?.hash&&block.hash!==r.blockHash))throw Error("conflict");
    if(views.every(([top,block])=>block?.hash&&Number(top?.number)>=r.blockNumber))return;
  }
  throw Error("pending");
}
async function resolveBundle(j,mark,hint,prime){
  mark("receipt");
  const saved=has(j.key+"-receipt")?load(j.key+"-receipt"):null;
  let hash=saved?.hash??hint;
  for(let i=0;!hash&&i<8;i++){
    if(i)await new Promise(r=>setTimeout(r,1500));
    hash=await bundlerHint(j).catch(()=>null);
    if(!hash && i===7)hash=await logHint(j).catch(()=>null);
  }
  if(!E.isHexString(hash,32))throw Error("pending");
  function parse(r){
    // The EntryPoint event binds this operation. Anyone may submit the bundle,
    // including through a contract, so the outer recipient proves nothing.
    assert(r.hash===hash && r.status===1);
    const scope=operationLogs(r.logs,j,true);
    const created=X.events(r,factoryContract,"Created").filter(e=>e.account===j.sender);
    assert.equal(created.length,j.active?0:1);
    if(!j.active)assert.equal(created[0].keyHash,j.owner);
    // A competing finalizer may have paid first. Keep our fee, never claim a payout here.
    if(scope.failed)return {hash,block:r.blockNumber,digest:j.digest,fee:scope.fee,gas:scope.gas,
      kind:"failed",failed:true,to:j.to,units:j.units};
    if(j.kind)return {hash,block:r.blockNumber,digest:j.digest,fee:scope.fee,gas:scope.gas,
      kind:j.kind,to:j.to,units:j.units,...(j.ownerOnly?{ownerOnly:true}:j.automatic?{ownerOnly:false}:{}),...checkAssetLogs(scope.logs,j)};
    const moves=X.events(scope,ct,"ConfidentialTransfer");
    if(j.withdrawn){
      assert.equal(moves.length,0);
      verifyWithdrawal(scope.logs,j);
      return {hash,block:r.blockNumber,digest:j.digest,fee:scope.fee,gas:scope.gas,withdrawn:j.withdrawn};
    }
    assert.equal(moves.length,j.activation?0:1);
    if(!j.activation)assert(moves[0].from===j.sender && moves[0].to===j.to);
    return {hash,block:r.blockNumber,digest:j.digest,fee:scope.fee,gas:scope.gas,
      ...(j.activation?{}:{handle:moves[0].amount})};
  }
  let a,b;
  for(let i=0;i<5;i++){
    const primary=p.getTransactionReceipt(hash).then(r=>{
      if(r&&prime&&j.priority&&j.kind==="unshield"&&!j.ownerOnly){
        const verified=parse(r);
        prime(j.sender,verified.requestId);
      }
      return r;
    });
    [a,b]=await Promise.all([primary,q.getTransactionReceipt(hash)]);
    if(a&&b)break;
    await new Promise(r=>setTimeout(r,1300));
  }
  if(!a||!b)throw Error("pending");
  assert(a.blockHash===b.blockHash && a.blockNumber===b.blockNumber && a.index===b.index);
  const parsed=[parse(a),parse(b)];
  assert.deepEqual(...parsed);
  if(!saved)await settled(a);
  record(j.key+"-receipt",parsed[0]);
  mark("receipts-checked");
  // The nonce is spent and the fee is final. Close the record, then report it.
  if(parsed[0].failed && !(j.kind==="finalize" && !j.ownerOnly))throw Error("reverted");
  return parsed[0];
}
// First observation uses both full receipts and the transaction. Subsequent
// verification must re-establish inclusion on both providers.
let prior;
export async function receipt(key, mark) {
  const j = load(key);
  if(j.bundled){
    if(has(key+"-receipt")){
      const saved=load(key+"-receipt");
      if(saved.cancelled||saved.superseded)throw Error(saved.cancelled?"cancelled":"superseded");
    }
    try{return await resolveBundle({...j,key},mark);}
    catch(e){
      // Activation resumes under its own record. Its name has no cancel variant.
      if(e.message!=="pending"||j.activation||!has(key+"-cancel"))throw e;
      return closeCancelled(j,key,mark);
    }
  }
  const sponsorAddress = E.getAddress(j.sponsor),
    fund = false,
    to = j.sponsored ? paymaster : fund ? X.T : X.EP;
  mark("receipt");
  let a, b, tx;
  if (prior?.hash === j.hash) {
    const saved = prior;
    const params = [E.toQuantity(saved.a.blockNumber), false];
    const headers = await Promise.all([p,q].map(endpoint =>
      endpoint.send("eth_getBlockByNumber", params)));
    if (!inCanonicalBlock(headers[0],saved.a) || !inCanonicalBlock(headers[1],saved.b)) {
      prior = undefined;
      throw Error("conflict");
    }
    ({a,b,tx} = saved);
    mark("canonical-inclusion");
  }
  for (let i = 0; !tx && i < 5; i++) {
    [a, b, tx] = await Promise.all([
      p.getTransactionReceipt(j.hash),
      q.getTransactionReceipt(j.hash),
      p.getTransaction(j.hash),
    ]);
    if (a && !b && tx && has(key+"-receipt")) {
      const prev = load(key+"-receipt");
      if (a.hash !== j.hash || prev.hash !== j.hash || prev.block !== a.blockNumber)
        throw Error("conflict");
      mark("receipt-by-block");
      const list = await q.send("eth_getBlockReceipts",[E.toQuantity(a.blockNumber)]);
      b = q._wrapTransactionReceipt(blockReceipt(list,a),await q.getNetwork());
    }
    if (a && b && tx) break;
    tx = undefined;
    if (i < 4) await new Promise((r) => setTimeout(r, 500 + i * 500));
  }
  if (!a || !b || !tx) throw Error("unknown");
  assert(
    a.blockHash === b.blockHash && a.blockNumber === b.blockNumber && a.index === b.index &&
      a.hash === j.hash &&
      b.hash === j.hash &&
      a.status === b.status &&
      a.gasUsed === b.gasUsed,
  );

  assert(
    tx.chainId === 97n &&
      tx.from === sponsorAddress &&
      tx.to === to &&
      tx.nonce === j.sponsorNonce &&
      tx.value === (j.sponsored ? float : 0n) &&
      tx.hash === j.hash &&
      E.keccak256(tx.data) === j.payload,
  );
  assert(a.fee <= (fund ? 2000000n : 4000000n) * price);
  if (a.status !== 1) throw Error("reverted");
  for (const r of [a, b]) {
    if (!fund) {
      const ops = X.events(r, ep, "UserOperationEvent"),
        created = X.events(r, factoryContract, "Created");
      assert(
        ops.length === 1 &&
          ops[0].sender === j.sender &&
          ops[0].nonce === BigInt(j.nonce) &&
          ops[0].userOpHash === j.digest,
      );
      if(j.sponsored){assert.equal(sponsorAddress,operator);auditSponsored(r,j,ep);}
      else assert.equal(ops[0].paymaster,E.ZeroAddress);
      if (!ops[0].success) throw Error("reverted");
      assert.equal(created.length, j.active ? 0 : 1);
      if (!j.active)
        assert(
          created[0].account === j.sender && created[0].keyHash === j.owner,
        );
    }
    const moves = X.events(r, ct, "ConfidentialTransfer");
    assert(
      moves.length === 1 && moves[0].from === j.sender && moves[0].to === j.to,
    );
    assert.equal(
      moves[0].amount,
      X.events(a, ct, "ConfidentialTransfer")[0].amount,
    );
  }
  const result = {
    hash: j.hash,
    block: a.blockNumber,
    ...(j.sponsored?{sponsored:true,debit:auditSponsored(a,j,ep)}:{}),
    fee: String(a.fee),
    gas: String(a.gasUsed),
    handle: X.events(a, ct, "ConfidentialTransfer")[0].amount,
  };
  record(key + "-receipt", result);
  prior = { hash: j.hash, a, b, tx };
  mark("receipts-checked");
  const { handle, ...pub } = result;
  emit({ receipt: key, ...pub });
  return result;
}
export function latest(sender,credit=false) {
  const prefix = (credit?"credit-":"op-") + E.getAddress(sender) + "-";
  const keys = fs
    .readdirSync(root)
    .map(name=>safe&&name.startsWith(safe.convert(prefix))?prefix+name.slice(safe.convert(prefix).length):name)
    .filter(
      (x) => x.startsWith(prefix) && /^\d+\.json$/.test(x.slice(prefix.length)),
    )
    .map((x) => x.slice(0, -5))
    .filter(has);
  return keys.sort((a, b) =>
    BigInt(a.slice(prefix.length)) > BigInt(b.slice(prefix.length)) ? -1 : 1,
  )[0];
}

export function assetKeys(sender){
  assert(safe);
  const prefix="asset-"+E.getAddress(sender)+"-",tag=safe.convert(prefix);
  return fs.readdirSync(root).filter(x=>x.startsWith(tag)&&/^\d+\.json$/.test(x.slice(tag.length)))
   .map(x=>prefix+x.slice(tag.length,-5)).sort((a,b)=>BigInt(a.slice(prefix.length))>BigInt(b.slice(prefix.length))?-1:1);
}
