import { AsyncLocalStorage } from "node:async_hooks";
import { isDeepStrictEqual } from "node:util";
import { Interface, ZeroHash } from "ethers";
import { ACL, T } from "./common.mjs";

const reads = new AsyncLocalStorage();
const abi = new Interface(["function persistAllowed(bytes32,address) view returns(bool)"]);

// Start exactly the checks the SDK requests for this pair of handles. The
// SDK still decodes the responses. No permission survives this operation.
export function beginAcl(client, account, handles, mark, contract = T) {
  const slots = new Map();
  const jobs = [];
  for (const h of new Set(handles)) {
    if (h === ZeroHash) continue;
    for (const who of [account,contract]) {
      const data = abi.encodeFunctionData("persistAllowed",[h,who]);
      const params = [{to: ACL,data},"latest"];
      const value = client.request({method:"eth_call",params});
      slots.set(data,{params,value,at:performance.now()});
      jobs.push(value.then(result => {
        if (result !== "0x"+"0".repeat(63)+"1") throw Error("unverified");
      }));
    }
  }
  return {
    done: Promise.all(jobs).then(()=>mark("acl-checked")),
    async run(work) {
      try { return await reads.run({slots,mark},work); }
      finally { slots.clear(); }
    }
  };
}

export function useAcl(request, fallback) {
  const scope = reads.getStore();
  const params = request?.params;
  const entry = scope?.slots.get(params?.[0]?.data);
  if (!entry || request.method !== "eth_call" || performance.now()-entry.at >= 10000 ||
      !isDeepStrictEqual(params,entry.params)) return fallback();
  scope.slots.delete(params[0].data);
  scope.mark("shared-acl-read");
  return entry.value;
}

const publicAbi=new Interface(["function isAllowedForDecryption(bytes32) view returns(bool)"]);
// A validated primary receipt can start a read on that same RPC. It cannot
// cause a relayer POST. Release the read only for the next matching action.
export function publicAclWindow(client,mark,clock=()=>performance.now()){
  let next;
  return {
    prime(sender,handle){
      if(next)return;
      const entry=readPublic(client,handle);
      entry.value.catch(()=>{}); // A lock or conflicting receipt can discard this read.
      next={sender,handle,entry,at:clock()};
      mark("public-acl-start");
    },
    take(sender,handle){
      const prior=next;
      next=undefined;
      if(!prior || prior.sender!==sender || prior.handle!==handle || clock()-prior.at>=5000)return;
      mark("public-acl-reused");
      return prior.entry;
    }
  };
}
function readPublic(client,handle){
  const data=publicAbi.encodeFunctionData("isAllowedForDecryption",[handle]);
  const params=[{to:ACL,data},"latest"];
  const at=performance.now();
  const value=client.request({method:"eth_call",params});
  return {params,value,at};
}
// Only settlementGate may start public decryption after dual receipt checks.
export async function withPublicAcl(client,handle,mark,decrypt,early){
  const data=publicAbi.encodeFunctionData("isAllowedForDecryption",[handle]);
  const params=[{to:ACL,data},"latest"];
  const entry=early&&isDeepStrictEqual(early.params,params)&&performance.now()-early.at<5000
    ?early:readPublic(client,handle);
  const {value}=entry;
  const slots=new Map([[data,entry]]);
  try{
    const [acl,result]=await Promise.allSettled([value,reads.run({slots,mark},async()=>decrypt())]);
    if(acl.status==="rejected")throw acl.reason;
    if(acl.value!=="0x"+"0".repeat(63)+"1")throw Error("unverified");
    if(result.status==="rejected")throw result.reason;
    return result.value;
  }finally{slots.clear();}
}
