import { together } from "./parallel.mjs";

// Keep the independent RPC active during the final, relatively large 1271
// call. Only the primary receives the signed permit. No result from this
// step may substitute for either provider during verification.
export function prepareProvider(primary, secondary, mark) {
  return {
    getChainId: () => primary.getChainId(),
    async call(request) {
      const [result, id] = await together([
        primary.call(request),
        secondary.send("eth_chainId", []),
      ]);
      if (typeof id !== "string" || !/^0x61$/i.test(id)) throw Error("conflict");
      mark("secondary-ready");
      return result;
    },
  };
}
