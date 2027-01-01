import {ownerToken} from "./owner-deployment.mjs";
import {destination} from "./assets.mjs";
import {assetsSession,assetHistory} from "./asset-live.mjs";
import {creditOp,withdrawCap} from "./credit.mjs";
import {quote} from "./fees.mjs";
import {walletFunds,selfPaid,available,activationLimit,price} from "./bundler.mjs";
import {route} from "./link.mjs";
import {initCode} from "./factory.mjs";
import { beginAcl } from "./acl.mjs";
import { checkedEvent } from "./inbox.mjs";
import { scanNodes, archiveNodes } from "./runtime.mjs";
import { liveSnapshot } from "./snapshot.mjs";
import assert from "node:assert/strict";
import { guardedRead, unmodified } from "./read-barrier.mjs";
import { warmRelayer } from "./link.mjs";
import { prepareProvider } from "./prepare-provider.mjs";
import { together } from "./parallel.mjs";
import {
  E,
  X,
  p,
  q,
  ct,
  ep,
  d,
  client,
  sdkFor,
  pq,
  MlDsa65PermitSigner,
} from "./runtime.mjs";
import {
  parseUnits,
  recipient,
  operation,
  confirm,
  cap,
  impl,
} from "./rules.mjs";
import {
  has,
  load,
  latest,
  submitOp,
  resumeActivation,
  release,
  assetKeys,
  encrypt,
  preparePublicKey,
  receipt,
  infrastructure,
  checkChains,
  factoryContract,
} from "./network.mjs";

export function session(ask, mark) {
  let identity, draft, withdrawal, reader, readerToken, checkedHash, checkedHandles;
  async function permit(t, preparing = false, contract=X.T) {
    if (!reader || readerToken!==contract) {
      mark("account-permit");
      const signer = new MlDsa65PermitSigner({
        account: t.address,
        contract,
        publicKey: E.getBytes(t.publicKey),
        client: preparing ? prepareProvider(client, q, mark) : client,
        sign: async ({ digest, permit:{message:m} }) =>
          E.getBytes((await ask("permit", digest,{start:Number(m.startTimestamp),key:m.publicKey,extra:m.extraData})).signature),
      });
      const sdk = sdkFor(signer);
      await signer.grant(sdk);
      reader = sdk;readerToken=contract;
      mark("permit-ready");
    }
  }
  async function reveal(t, handles, confirmed, contract=X.T) {
    await permit(t,false,contract);
    mark("decrypt");
    const unique = [...new Set(handles)].filter(
      (h) => h !== E.ZeroHash,
    );
    const values = unique.length
      ? await reader.decryption.decryptValues(
          unique.map((encryptedValue) => ({
            encryptedValue,
            contractAddress: contract,
          })),
          { type: "euint64" },
        )
      : {};
    if (confirmed) await confirmed;
    const result = handles.map((h) => (h === E.ZeroHash ? "0" : String(BigInt(values[h]))));
    mark(unique.length ? "decrypted" : "no-decrypt-needed");
    return result;
  }
  async function state(t, checkingFunds=false, contract=X.T) {
    const sender = t.address,
      owner = E.keccak256(t.publicKey);
    const deployed = () => {
      const w = new E.Contract(sender, X.walletABI, p);
      return Promise.all([w.ownerKeyHash(), w.entryPoint(), w.getNonce()]);
    };
    // Only schedule these reads early for previously confirmed accounts.
    const previous = latest(sender);
    const known = previous && (has(previous + "-receipt") || load(previous).active === true);
    const [a, b, h, predicted, facts] = await Promise.all([
      p.getCode(sender),
      q.getCode(sender),
      (contract===X.T?ct:new E.Contract(contract,X.tokenABI,p)).confidentialBalanceOf(sender),
      factoryContract.predict(owner),
      known ? deployed() : null,
      infrastructure(),
      // walletFunds also verifies chain 97 on both of these providers.
      checkingFunds ? null : checkChains(),
    ]);
    assert.equal(predicted, sender);
    assert.equal(a, b);
    const active = a !== "0x";
    let nonce = "0";
    if (active) {
      const [hash, entry, n] = facts ?? await deployed();
      assert.equal(hash, owner);
      assert.equal(entry, X.EP);
      assert.equal(
        a.toLowerCase(),
        "0x363d3d373d3d3d363d73" +
          impl.slice(2).toLowerCase() +
          "5af43d82803e903d91602b57fd5bf3" +
          owner.slice(2),
      );
      nonce = String(n);
    }
    mark("state-ready");
    return { active, nonce, sender, owner, h };
  }
  function knownHash(key){
    const j=load(key);
    return j.bundled && has(key+"-receipt") ? load(key+"-receipt").hash : j.hash;
  }
  async function reconcile(t, key, verify) {
    if (!key) throw Error("unknown");
    const j = load(key);
    j.hash=knownHash(key);
    assert.equal(j.sender, t.address);
    assert.equal(j.owner, E.keccak256(t.publicKey));
    // The chain and account must be authenticated before authorizing a permit.
    // A previously authenticated account can ask the SDK to refresh its
    // signature check while both chains of receipt observations are read.
    const known = checkedHash === j.hash && t.hash === j.hash;
    const previous = verify && known && reader && checkedHandles?.hash === j.hash ? checkedHandles : null;
    // The compact read only applies to a previously authenticated transfer.
    // Its results still have to pass both providers and the live ACL barrier.
    const grouped = previous && previous.handle !== previous.balance &&
      ![previous.handle,previous.balance].includes(E.ZeroHash);
    const fast = grouped ? liveSnapshot(t,[previous.handle,previous.balance],
      {p,q,d,checkChains,mark,compact:true}) : null;
    const snapshotTask=fast?.state ?? state(t);
    const receiptTask = receipt(key, mark);
    let pending;
    if (previous) {
      const handles = [previous.handle, previous.balance];
      const acl = beginAcl(fast?.client ?? client, t.address, handles, mark);
      const confirmed = together([snapshotTask,receiptTask,acl.done]).then(([s,r]) =>
        unmodified(s,r,j,previous));
      checkedHandles = undefined;
      pending = acl.run(() => guardedRead(confirmed, () => reveal(t, handles, confirmed)));
    }
    const [rc, snapshot, early] = await together([
      receiptTask, snapshotTask, pending,
      verify && !reader && known ? snapshotTask.then(snapshot => {
        if (!snapshot.active || BigInt(snapshot.nonce) <= BigInt(j.nonce)) throw Error("inactive");
        return permit(t);
      }) : null,
      verify && !reader ? warmRelayer() : null,
    ]);
    // A first snapshot may precede inclusion. Re-read before exposing a stale result.
    const st = snapshot.active && BigInt(snapshot.nonce)>BigInt(j.nonce)
      ? snapshot : await state(t);
    assert(st.active && BigInt(st.nonce) > BigInt(j.nonce));
    checkedHash = rc.hash;
    checkedHandles = { hash: rc.hash, handle: rc.handle, balance: st.h };
    const out = {
      hash: rc.hash,
      to: j.to,
      nonce: j.nonce,
      activated: !j.active,
      sponsored: !!j.sponsored, fee: rc.fee,
      block: rc.block,
    };
    if (verify) {
      const [actual, balance] = early ?? await reveal(t, [rc.handle, st.h]);
      return { ...out, actual, balance };
    }
    return out;
  }
  const assets=assetsSession({ask,state,mark,reveal});
  return async function run(t) {
    const { action, address: sender, publicKey } = t;
    assert.equal(E.getAddress(sender), sender);
    assert.equal(E.dataLength(publicKey), 1952);
    identity ??= publicKey;
    assert.equal(identity, publicKey);
    if(t.sponsored||t.review?.sponsored)throw Error("changed");
    const lastCredit=latest(sender,true);
    const unpaid=lastCredit && !has(lastCredit+"-receipt");
    if(action==="fees"){
      const [funds]=await Promise.all([walletFunds([p,q],sender),infrastructure()]);
      return {address:sender,...quote(funds.total),creditPending:!!unpaid,withdrawCap:String(withdrawCap),
        availableCredit:String(funds.deposit>withdrawCap?funds.deposit-withdrawCap:0n),native:String(funds.native),deposit:String(funds.deposit),
        ...(t.activation?{feeEstimate:String(450000n*price),feeCap:String(activationLimit*price)}:{})};
    }
    const key = latest(sender);
    if(action==="release"){
      const open=[key,lastCredit,...assetKeys(sender)].find(k=>k&&!has(k+"-receipt"));
      if(!open||t.confirmed!==true)throw Error("unknown");
      const j=load(open),owner=E.keccak256(publicKey);
      assert(j.sender===sender&&j.owner===owner);
      await Promise.all([checkChains(),infrastructure()]);
      return release(open,mark,async(digest,details)=>{
        const sig=(await ask("cancel",digest,details)).signature;
        assert(pq.verify(E.getBytes(sig),E.getBytes(digest),E.getBytes(publicKey)));
        return E.concat([publicKey,sig]);
      });
    }
    if(["assetReview","proveReview","assetSend","review","submit","activate","creditReview","withdraw"].includes(action)){
      if(assetHistory(sender).some(x=>x.pending))throw Error("assetPending");
    }
    if(["assetReview","proveReview","assetSend"].includes(action)){
      if(unpaid)throw Error("creditPending");
      if(key&&!has(key+"-receipt"))throw Error("pending");
    }
    if(["assets","assetLog","assetCheck","assetReview","proveReview","assetSend","findUnwrap"].includes(action))return assets(t);
    if(action==="checkCredit"){
      if(!lastCredit)throw Error("unknown");
      const j=load(lastCredit);
      assert(j.sender===sender&&j.owner===E.keccak256(publicKey)&&j.withdrawn);
      await Promise.all([checkChains(),infrastructure()]);
      return receipt(lastCredit,mark);
    }
    if(unpaid && ["review","submit","activate","creditReview","withdraw"].includes(action))throw Error("creditPending");
    if (action === "prepareRead") {
      if (!key || !checkedHash || t.hash !== checkedHash || knownHash(key) !== t.hash)
        throw Error("changed");
      await together([state(t).then(snapshot => {
        if (!snapshot.active || BigInt(snapshot.nonce) <= BigInt(load(key).nonce))
          throw Error("inactive");
        return permit(t, true);
      }), warmRelayer()]);
      return { ready: true };
    }
    if (action === "recover" || action === "verify") {
      if (t.hash && (!key || knownHash(key) !== t.hash)) throw Error("changed");
      return reconcile(t, key, action === "verify");
    }
    if (key && !has(key + "-receipt") && ["review", "submit", "creditReview", "withdraw"].includes(action))
      throw Error("pending");
    if(action==="creditReview"||action==="withdraw"){
      const saved=withdrawal;
      withdrawal=null;
      const [st,funds]=await Promise.all([state(t),walletFunds([p,q],sender),available(route)]);
      if(!st.active || funds.deposit<=withdrawCap)throw Error("credit");
      const amount=String(funds.deposit-withdrawCap);
      const op=creditOp(sender,st.nonce,amount);
      const digest=X.digest(op);
      assert.equal(await ep.getUserOpHash(op),digest);
      const name="credit-"+sender+"-"+st.nonce;
      if(has(name)||has("op-"+sender+"-"+st.nonce))throw Error("pending");
      if(action==="creditReview"){
        withdrawal={sender,active:true,nonce:st.nonce,deposit:String(funds.deposit),withdrawn:amount,
          cap:String(withdrawCap),digest,chain:97,expires:Date.now()+180000};
        return withdrawal;
      }
      if(!saved||Date.now()>=saved.expires)throw Error("expired");
      assert.deepEqual(t.review,saved);
      if(saved.digest!==digest||saved.withdrawn!==amount||!t.confirmed)throw Error("changed");
      const sig=(await ask("withdrawal",digest)).signature;
      assert(pq.verify(E.getBytes(sig),E.getBytes(digest),E.getBytes(publicKey)));
      op.signature=E.concat([publicKey,sig]);
      await submitOp(mark,name,op,{sender,owner:st.owner,active:true,nonce:st.nonce,digest,withdrawn:amount});
      return receipt(name,mark);
    }
    if (action === "review") {
      destination(t.to, sender);
      parseUnits(t.amount);
      // Public parameters only. No amount, permit or private key is sent here.
      void preparePublicKey().catch(() => {});
    }
    mark("state");
    const balanceToken=action==="balance"&&t.ownerOnly===true?ownerToken:X.T;
    const candidate = action === "submit" ? confirm(draft, t.review, Date.now()) : null;
    const [st, funds, chainDigest] = await Promise.all([
      state(t, action==="review",balanceToken),
      action === "review" ? walletFunds([p,q],sender) : null,
      candidate ? ep.getUserOpHash(candidate) : null,
    ]);
    if (action === "status")
      return {
        active: st.active,
        nonce: st.nonce,
        hasCiphertext: st.h !== E.ZeroHash,
      };
    if(action==="activate"){
      if(st.active)return {existing:true};
      const key="activate-"+sender;
      const resuming=has(key);
      if(resuming&&has(key+"-receipt")||st.nonce!=="0" || (latest(sender)&&!has(latest(sender)+"-receipt")))throw Error("pending");
      const op=selfPaid(X.unsigned(sender,new E.Interface(X.walletABI).encodeFunctionData("ownerKeyHash")),true);
      op.initCode=initCode(st.owner,false);
      const digest=X.digest(op);
      assert.equal(await ep.getUserOpHash(op),digest);
      const sig=(await ask("activation",digest)).signature;
      assert(pq.verify(E.getBytes(sig),E.getBytes(digest),E.getBytes(publicKey)));
      op.signature=E.concat([publicKey,sig]);
      if(resuming)await resumeActivation(mark,key,op);
      else await submitOp(mark,key,op,{owner:st.owner,sender,activation:true,active:false,nonce:"0",digest});
      const proof=await receipt(key,mark);
      assert((await state(t)).active);
      return {...proof,active:true};
    }
    if(action==="detail"){
      if(!st.active)throw Error("inactive");
      const row=await checkedEvent(scanNodes,sender,t.event).catch(error=>{
        if(error.code!=="H0S200_4444")throw error;
        return checkedEvent(archiveNodes,sender,t.event);
      });
      const [actual]=await reveal(t,[row.handle]);
      return {...row,actual};
    }
    if (action === "balance") {
      if (!st.active) throw Error("inactive");
      const t0 = Date.now();
      const [balance] = await reveal(t, [st.h],null,balanceToken);
      return { balance, reused:false, decodeMs: Date.now() - t0 };
    }
    if (action === "review") {
      if(!st.active && has("activate-"+sender))throw Error("pending");
      // An inactive account cannot decrypt its balance. A private transfer above
      // the balance moves zero and still costs a fee, so it must be checkable.
      if(!st.active)throw Error("inactive");
      draft = null;
      const to = recipient(t.to, sender),
        units = parseUnits(t.amount);
      if (st.h === E.ZeroHash) throw Error("empty");
      if (funds.total < BigInt(cap)) throw Error("sponsor");
      mark("encrypt");
      // Only after validating chain, account, recipient, amount and fee reserve.
      // No user operation can be prepared if either proof or balance check fails.
      const [input, balance] = await together([
        encrypt(sender, units),
        reveal(t, [st.h]),
        // Check only public bundler capabilities while generating the proof.
        // submitOp still checks the bundler again before any broadcast.
        available(route),
      ]);
      if (BigInt(balance[0]) < BigInt(units)) throw Error("funds");
      const plan = {
        ...st,
        to,
        units,
        chain: 97,
        cap,
        input,

      };
      const op = operation(plan),
        digest = X.digest(op);
      mark("check-digest");
      const onchain=await ep.getUserOpHash(op);
      assert.equal(onchain,digest);
      const expires = Date.now() + 180000;
      draft = { ...plan, digest, expires };
      return {
        sender,

        to,
        units,
        chain: 97,
        cap:plan.cap,
        ...quote(funds.total,0n),
        nonce: st.nonce,
        active: st.active,
        digest,
        expires,
      };
    }
    assert.equal(action, "submit");
    const plan = draft;
    draft = null;
    const op = confirm(plan, t.review, Date.now());

    for (const k of ["sender", "owner", "h", "nonce", "active"])
      if (st[k] !== plan[k]) throw Error("changed");
    assert.equal(chainDigest, plan.digest);
    const name = "op-" + sender + "-" + st.nonce;
    if (has(name)) throw Error("pending");
    if (Date.now() >= plan.expires) throw Error("expired");
    mark("user-operation");
    const sig = (await ask("operation", plan.digest,plan.input)).signature;
    assert(
      pq.verify(
        E.getBytes(sig),
        E.getBytes(plan.digest),
        E.getBytes(publicKey),
      ),
    );
    op.signature = E.concat([publicKey, sig]);
    const { owner, nonce, active, to, digest } = plan;
    await submitOp(mark,name,op,{
      owner,
      sender,
      nonce,
      active,
      to,
      digest,
    });
    return reconcile(t, name, false);
  };
}
