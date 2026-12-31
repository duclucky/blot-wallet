import assert from "node:assert/strict";
import { ethers as E } from "ethers";

// Only receipt-derived handles can leave the wallet for public decryption.
// Bind the pending request to one session. Reopening uses both RPCs again.
export function settlementGate() {
  let verified;
  function remember(sender, handle, ownerOnly=false) {
    assert(E.isHexString(handle, 32) && handle !== E.ZeroHash);
    verified = { sender, handle, ownerOnly };
  }
  async function prepare(sender, handle, checks, decrypt, simulate, ownerOnly=false) {
    assert(verified && verified.ownerOnly === ownerOnly && verified.sender === sender && verified.handle === handle, "changed");
    verified = undefined;
    // Drain both tasks. No stale proof or network event may reach the next action.
    const [validation, result] = await Promise.allSettled([
      checks(),
      (async () => {
        const { clearValues, abiEncodedClearValues, decryptionProof } = await decrypt(handle);
        const amount = BigInt(clearValues[handle]);
        if (amount === 0n) throw Error("zeroBurn");
        assert(amount > 0n && amount < (1n << 64n));
        assert.equal(abiEncodedClearValues.toLowerCase(), E.AbiCoder.defaultAbiCoder().encode(["uint64"], [amount]));
        assert(E.isHexString(decryptionProof) && E.dataLength(decryptionProof) > 0 && E.dataLength(decryptionProof) <= 16384);
        const payout = { handle, units: String(amount), proof: decryptionProof };
        await simulate(payout);
        return payout;
      })(),
    ]);
    if (validation.status === "rejected") throw validation.reason;
    if (result.status === "rejected") throw result.reason;
    return [validation.value, result.value];
  }
  return { remember, prepare };
}
