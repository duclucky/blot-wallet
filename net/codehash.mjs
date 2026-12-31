import { getAddress } from "ethers";
// Read only, via eth_call without a recipient. Execute init code in the RPC's
// discarded simulation. Two EXTCODEHASH results are returned in address order.
export function codeHashCall(first, second) {
  const address = a => getAddress(a).slice(2).toLowerCase();
  // PUSH20, EXTCODEHASH, PUSH1 offset, MSTORE twice. RETURN memory[0:64].
  return { data: "0x73"+address(first)+"3f60005273"+address(second)+"3f60205260406000f3" };
}
export function checkCodeHashes(value, first, second) {
  if (typeof value !== "string" || !/^0x[0-9a-fA-F]{128}$/.test(value) ||
      value.toLowerCase() !== (first+second.slice(2)).toLowerCase())
    throw Error("conflict");
}
