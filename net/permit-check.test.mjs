import {test} from "node:test";
import assert from "node:assert/strict";
import {permitSession, readWithPermitCheck as check, withPermitCheck as scoped} from "./permit-check.mjs";

const wallet="0x"+"12".repeat(20), other="0x"+"34".repeat(20);
const call={to:wallet,data:"0x1626ba7e1234",gas:"0x3d090"};
const req=(options={},block="latest")=>({method:"eth_call",params:[{...call,...options},block]});
const accepted="0x1626ba7e"+"00".repeat(28);

test("only a successful signature check within this operation can be reused",async()=>{
  let calls=0;
  const rpc=async()=>{calls++;return accepted};
  await scoped(wallet,async()=>{
    assert.equal(await check(rpc,req(),()=>0),accepted);
    assert.equal(await check(rpc,req(),()=>9999),accepted);
    assert.equal(calls,1);
    await check(rpc,req(),()=>10000);
    assert.equal(calls,2);
    await check(rpc,req({gas:"0x40000"}));
    await check(rpc,req({data:"0x1626ba7e5678"}));
    assert.equal(calls,4);
  });
  await scoped(wallet,()=>check(rpc,req()));
  await check(rpc,req());
  assert.equal(calls,6);
});

test("ACL, other wallets, block tags, overrides and providers do not share approvals",async()=>{
  let calls=0;
  const rpc=async()=>{calls++;return accepted};
  await scoped(wallet,async()=>{
    await check(rpc,req());
    for(const r of [req({data:"0xabcdef12"}), req({to:other}), req({from:other}),
      req({},"pending"),{method:"eth_chainId",params:[]},
      {method:"eth_call",params:[call,"latest",{}]}]){
      await check(rpc,r);
      await check(rpc,r);
    }
    await check(async()=>rpc(),req());
  });
  // The chain number is the one public answer that one operation asks for once.
  assert.equal(calls,13);
});
test("one chain answer serves one operation and one provider, and a failure is asked again",async()=>{
  const chain={method:"eth_chainId",params:[]};
  let calls=0,clock=0,down=true;
  const rpc=async()=>{calls++;if(down)throw Error("offline");return "0x61"};
  const other=async()=>{calls++;return "0x38"};
  await scoped(wallet,async()=>{
    await assert.rejects(check(rpc,chain,()=>clock),/offline/);
    down=false;
    for(let i=0;i<3;i++)assert.equal(await check(rpc,chain,()=>clock),"0x61");
    assert.equal(calls,2);
    assert.equal(await check(other,chain,()=>clock),"0x38");
    clock=20000;
    assert.equal(await check(other,chain,()=>clock),"0x38");
    assert.equal(calls,4);
  });
  await scoped(wallet,()=>check(rpc,chain,()=>clock));
  assert.equal(calls,5);
  await check(rpc,chain);await check(rpc,chain);
  assert.equal(calls,7); // Outside an operation nothing is shared.
});

test("an RPC failure, wrong magic or malformed return cannot approve a signature",async()=>{
  let calls=0;
  const rpc=async()=>{calls++;
    if(calls===1)throw Error("offline");
    return ["","", "0x1626ba7e","0x"+"00".repeat(32),accepted][calls];
  };
  await scoped(wallet,async()=>{
    await assert.rejects(check(rpc,req()),/offline/);
    assert.notEqual(await check(rpc,req()),accepted);
    assert.notEqual(await check(rpc,req()),accepted);
    assert.equal(await check(rpc,req()),accepted);
    assert.equal(await check(rpc,req()),accepted);
  });
  assert.equal(calls,4);
});

test("concurrent contexts and late callbacks cannot read each other's result",async()=>{
  let calls=0, late;
  const rpc=async()=>{calls++;return accepted};
  await Promise.all([1,2].map(()=>scoped(wallet,async()=>{
    await check(rpc,req());
    await check(rpc,req());
    late=new Promise(res=>setTimeout(()=>res(check(rpc,req())),15));
  })));
  assert.equal(calls,2);
  await late;
  assert.equal(calls,4);
});

test("only the very next verification of this prepared transfer can continue the check",async()=>{
  const task={action:"prepareRead",address:wallet,publicKey:"key",hash:"tx"};
  const verify={...task,action:"verify"};
  let calls=0;
  const rpc=async()=>{calls++;return accepted};
  const begin=permitSession();
  const run=(t,ms=1)=>begin(t)(()=>check(rpc,req(),()=>ms));
  await run(task);
  await run(verify);
  assert.equal(calls,1);
  await run(verify);
  assert.equal(calls,2);
  for(const changed of [{hash:"x"},{publicKey:"y"},{address:other},{action:"balance"}]){
    const n=calls;
    await run(task);
    await run({...verify,...changed});
    await run(verify);
    assert.equal(calls,n+3);
  }
  const n=calls;
  await run(task);
  await run(verify,10001);
  await assert.rejects(begin(task)(async()=>{await check(rpc,req(),()=>1);throw Error("stop")}));
  await run(verify);
  assert.equal(calls,n+4);
});

test("different RPC, digest, gas or session require a new live read after preparation", async()=>{
  const task={action:"prepareRead",address:wallet,publicKey:"key",hash:"tx"};
  let calls=0;
  const rpc=async()=>{calls++;return accepted};
  const begin=permitSession();
  for(const [scope,endpoint,request] of [
    [permitSession(),rpc,req()],[begin,()=>rpc(),req()],
    [begin,rpc,req({data:"0x1626ba7eabcd"})],[begin,rpc,req({gas:"0x44000"})]
  ]){
    await begin(task)(()=>check(rpc,req()));
    await scope({...task,action:"verify"})(()=>check(endpoint,request));
  }
  assert.equal(calls,8);
});
