// A receipt and its ordered transaction are fixed by a canonical block hash.
// The session retains the two previously validated receipts in memory only.
export function inCanonicalBlock(header, receipt) {
  if (!header || !/^0x[0-9a-fA-F]{64}$/.test(header.hash) ||
      !/^0x[0-9a-fA-F]+$/.test(header.number) ||
      !Number.isSafeInteger(receipt.index) || receipt.index < 0 ||
      !Array.isArray(header.transactions)) return false;
  return BigInt(header.number) === BigInt(receipt.blockNumber) &&
    header.hash === receipt.blockHash && header.transactions[receipt.index] === receipt.hash;
}

// A node can retain a block while its transaction lookup index has expired.
// Use only the receipt at the authenticated byte-for-byte transaction position.
export function blockReceipt(list, first) {
  const candidate = list?.[first.index];
  if (!Array.isArray(list) || !candidate || !Number.isSafeInteger(first.index) ||
      first.index < 0 || candidate.transactionHash !== first.hash ||
      candidate.blockHash !== first.blockHash ||
      !/^0x[0-9a-f]+$/i.test(candidate.blockNumber) ||
      !/^0x[0-9a-f]+$/i.test(candidate.transactionIndex) ||
      BigInt(candidate.blockNumber) !== BigInt(first.blockNumber) ||
      BigInt(candidate.transactionIndex) !== BigInt(first.index) ||
      list.filter(x => x?.transactionHash === first.hash).length !== 1)
    throw Error("conflict");
  return candidate;
}
