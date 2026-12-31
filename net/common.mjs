import {zamaCalls} from "./zama-calls.mjs";
import { ethers as E } from "ethers";
export const T = "0xbD875FBC6048461f703691793049Da082CeF9e78",
  U = "0xF468c93b4F9c5Fc72698d0674B7C5c61ceD124DC",
  EP = "0x4337084D9E255Ff0702461CF8895CE9E3b5Ff108",
  ACL = "0x9Adac873Ae2f737AF011f0778305Cff0B220ac36";
export const pubABI = [
  "function mint(address,uint256)",
  "function approve(address,uint256)",
  "function allowance(address,address) view returns(uint256)",
  "function balanceOf(address) view returns(uint256)",
  "event Transfer(address indexed from,address indexed to,uint256 value)",
];
export const tokenABI = [
  "function underlying() view returns(address)",
  "function rate() view returns(uint256)",
  "function wrap(address,uint256) returns(bytes32)",
  "function confidentialBalanceOf(address) view returns(bytes32)",
  "function confidentialTransfer(address,bytes32,bytes) returns(bytes32)",
  "function isOperator(address,address) view returns(bool)",
  "event ConfidentialTransfer(address indexed from,address indexed to,bytes32 indexed amount)",
];
export const walletABI = [
  "function ownerKeyHash() view returns(bytes32)",
  "function entryPoint() view returns(address)",
  "function execute(bytes32,bytes) payable",
  "function getNonce() view returns(uint256)",
];
export const fields =
  "address sender,uint256 nonce,bytes initCode,bytes callData,bytes32 accountGasLimits,uint256 preVerificationGas,bytes32 gasFees,bytes paymasterAndData";
export const tuple = "(" + fields + ",bytes signature)";
export const epABI = [
  "function getUserOpHash(" + tuple + ") view returns(bytes32)",
  "function handleOps(" + tuple + "[],address payable)",
  "event UserOperationEvent(bytes32 indexed userOpHash,address indexed sender,address indexed paymaster,uint256 nonce,bool success,uint256 actualGasCost,uint256 actualGasUsed)",
  "error FailedOp(uint256,string)",
];
export const batch = "tuple(address target,uint256 value,bytes callData)[]";
export const mode = "0x01" + "00".repeat(31);
export const pack = (target, callData) =>
  new E.Interface(walletABI).encodeFunctionData("execute", [
    mode,
    E.AbiCoder.defaultAbiCoder().encode([batch], [[[target, 0n, callData]]]),
  ]);
export const payment=(dest,input)=>zamaCalls.transfer(T,dest,...input);
export function unsigned(sender, callData) {
  return {
    sender,
    nonce: "0",
    initCode: "0x",
    callData,
    accountGasLimits: E.solidityPacked(
      ["uint128", "uint128"],
      [320000, 1550000],
    ),
    preVerificationGas: "155000",
    gasFees: E.ZeroHash,
    paymasterAndData: "0x",
    signature: "0x",
  };
}
export function digest(op) {
  const types = {
    PackedUserOperation: fields.split(",").map((f) => {
      const [type, name] = f.split(" ");
      return { type, name };
    }),
  };
  return E.TypedDataEncoder.hash(
    { name: "ERC4337", version: "1", chainId: 97, verifyingContract: EP },
    types,
    op,
  );
}
export function bindings(p) {
  return {
    ep: new E.Contract(EP, epABI, p),
    ct: new E.Contract(T, tokenABI, p),
    usd: new E.Contract(U, pubABI, p),
    acl: new E.Contract(
      ACL,
      [
        "function persistAllowed(bytes32,address) view returns(bool)",
        "function isAllowedForDecryption(bytes32) view returns(bool)",
        "event Allowed(address indexed caller,address indexed account,bytes32 handle)",
      ],
      p,
    ),
  };
}
export function events(r, c, name) {
  return r.logs
    .filter((l) => l.address === c.target)
    .map((l) => c.interface.parseLog(l))
    .filter((e) => e?.name === name)
    .map((x) => x.args);
}
export function onchainCall(op, payer) {
  return new E.Interface(epABI).encodeFunctionData("handleOps", [[op], payer]);
}
