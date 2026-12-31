import { ethers as E } from "ethers";
export const factory = "0x58976edAe66B251557E9537F4C915f4afaCbA54c";
export const impl = "0x61309e0650427CE2e2085f5C52Bf7BbeaF2AB582";
export const fa = new E.Interface([
  "function create(bytes32) returns(address)",
  "function predict(bytes32) view returns(address)",
  "function implementation() view returns(address)",
  "event Created(address indexed account,bytes32 indexed keyHash)",
]);
export function initCode(hash, active) {
  return active
    ? "0x"
    : E.concat([factory, fa.encodeFunctionData("create", [hash])]);
}
