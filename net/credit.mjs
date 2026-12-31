import assert from "node:assert/strict";
import {ethers as E} from "ethers";
import * as X from "./common.mjs";
import {price,selfPaid,withdrawLimit} from "./bundler.mjs";
export const withdrawCap=withdrawLimit*price;
export const credit=new E.Interface([
  "function withdrawTo(address payable,uint256)",
  "event Withdrawn(address indexed account,address withdrawAddress,uint256 amount)"
]);
export function creditOp(sender,nonce,amount){
  assert(typeof amount==="string" && /^[1-9][0-9]{0,38}$/.test(amount) && BigInt(amount)<(1n<<128n));
  assert(/^\d+$/.test(nonce) && BigInt(nonce)<(1n<<64n));
  const data=credit.encodeFunctionData("withdrawTo",[sender,amount]);
  return selfPaid({...X.unsigned(sender,X.pack(X.EP,data)),nonce},"withdraw");
}
export function verifyWithdrawal(logs,j){
  const found=logs.filter(l=>l.address===X.EP&&l.topics[0]===credit.getEvent("Withdrawn").topicHash);
  assert.equal(found.length,1);
  const event=credit.parseLog(found[0]).args;
  assert(event.account===j.sender && event.withdrawAddress===j.sender && String(event.amount)===j.withdrawn);
}
