import { AsyncLocalStorage } from "node:async_hooks";
const requests = new AsyncLocalStorage();

// The SDK can check the permit and ACL in parallel with the receipt. It may
// submit the encrypted handles only after both providers confirm the operation.
export async function guardedRead(confirmed, work) {
  const scope={active:true, posted:false, approved:confirmed.then(()=>true,()=>false)};
  try {
    const result=await requests.run(scope,work);
    if (!await scope.approved) throw Error("changed");
    return result;
  } finally {
    scope.active=false;
  }
}
export async function authorizePost() {
  const scope=requests.getStore();
  if (!scope) return;
  if (!await scope.approved || scope.posted || !scope.active) throw Error("changed");
  scope.posted=true;
}
export function unmodified(snapshot,receipt,operation,expected) {
  if (!snapshot.active || BigInt(snapshot.nonce)<=BigInt(operation.nonce) ||
      operation.hash!==expected.hash || receipt.hash!==expected.hash ||
      receipt.handle!==expected.handle || snapshot.h!==expected.balance)
    throw Error("changed");
}
