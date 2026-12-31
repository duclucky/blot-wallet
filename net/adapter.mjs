import assert from "node:assert/strict";
import { ml_dsa65 } from "@noble/post-quantum/ml-dsa.js";
import { BaseSigner } from "@zama-fhe/sdk";
import { bscTestnet } from "@zama-fhe/sdk/chains";
import { bytesToHex, concatHex, encodeFunctionData, getAddress, hashTypedData, hexToBytes, isHex, padHex, parseAbi, zeroAddress, zeroHash, } from "viem";
import { hashTypedData as nestedHash, wrapTypedDataSignature } from "viem/experimental/erc7739";
const primaryType = "UserDecryptRequestVerification";
const fields = [
    { name: "userAddress", type: "address" },
    { name: "publicKey", type: "bytes" },
    { name: "allowedContracts", type: "address[]" },
    { name: "startTimestamp", type: "uint256" },
    { name: "durationSeconds", type: "uint256" },
    { name: "extraData", type: "bytes" },
];
const domainFields = [
    { name: "name", type: "string" },
    { name: "version", type: "string" },
    { name: "chainId", type: "uint256" },
    { name: "verifyingContract", type: "address" },
];
const abi = parseAbi(["function isValidSignature(bytes32, bytes) view returns (bytes4)"]);
const day = 86400n;
function uint(value) {
    assert(typeof value === "bigint" ||
        typeof value === "string" ||
        (typeof value === "number" && Number.isSafeInteger(value)));
    assert(/^(0|[1-9][0-9]*)$/.test(String(value)), "Expected unsigned integer");
    return BigInt(value);
}
function checkedPermit(input, account, contract) {
    const { domain, types, message } = input;
    assert.equal(input.primaryType, primaryType);
    assert.deepEqual(Object.keys(domain).sort(), domainFields.map((f) => f.name).sort());
    assert.equal(domain.name, "Decryption");
    assert.equal(domain.version, "1");
    assert.equal(uint(domain.chainId), BigInt(bscTestnet.id));
    assert.equal(getAddress(String(domain.verifyingContract)), bscTestnet.verifyingContractAddressDecryption);
    assert.deepEqual(types[primaryType], fields, "Expected Permit V2 fields");
    if ("EIP712Domain" in types)
        assert.deepEqual(types.EIP712Domain, domainFields);
    assert(Object.keys(types).every((key) => key === primaryType || key === "EIP712Domain"));
    assert.deepEqual(Object.keys(message).sort(), fields.map((f) => f.name).sort());
    assert.equal(getAddress(String(message.userAddress)), account);
    assert(Array.isArray(message.allowedContracts));
    assert.deepEqual(message.allowedContracts.map((value) => getAddress(value)), [contract]);
    const startTimestamp = uint(message.startTimestamp);
    const durationSeconds = uint(message.durationSeconds);
    const now = BigInt(Math.floor(Date.now() / 1000));
    assert(durationSeconds === day && startTimestamp <= now && now < startTimestamp + day, "Expected an active one-day permit");
    const { publicKey, extraData } = message;
    assert(isHex(publicKey) && publicKey.length > 2 && publicKey.length % 2 === 0);
    assert(isHex(extraData) && extraData.length % 2 === 0);
    return {
        domain: {
            name: "Decryption",
            version: "1",
            chainId: bscTestnet.id,
            verifyingContract: bscTestnet.verifyingContractAddressDecryption,
        },
        primaryType,
        types: { [primaryType]: fields },
        message: {
            userAddress: account,
            publicKey,
            allowedContracts: [contract],
            startTimestamp,
            durationSeconds,
            extraData,
        },
    };
}
/** Permit-only adapter for the MLDSA65Account wallet on BSC testnet. */
export class MlDsa65PermitSigner extends BaseSigner {
    address;
    contract;
    #key;
    #client;
    #sign;
    constructor(options) {
        const address = getAddress(options.account);
        super({ address, chainId: bscTestnet.id });
        this.address = address;
        this.contract = getAddress(options.contract);
        assert(this.address !== zeroAddress &&
            this.contract !== zeroAddress &&
            this.address !== this.contract);
        assert.equal(options.publicKey.length, 1952, "Invalid ML-DSA-65 public key length");
        this.#key = Uint8Array.from(options.publicKey);
        this.#sign = options.sign;
        this.#client = options.client;
    }
    async writeContract() {
        throw Error("Permit-only signer cannot submit transactions");
    }
    onDispose() {
        this.#sign = undefined;
    }
    async signTypedData(input) {
        return (await this.#signPermit(input)).signature;
    }
    async #signPermit(input) {
        const sign = this.#sign;
        assert(sign, "Disposed signer");
        const permit = structuredClone(input);
        const data = checkedPermit(permit, this.address, this.contract);
        const verifierDomain = {
            name: "MLDSA65Account",
            version: "1",
            chainId: bscTestnet.id,
            verifyingContract: this.address,
            salt: zeroHash,
        };
        const permitDigest = hashTypedData(data);
        const digest = nestedHash({ ...data, verifierDomain });
        assert.equal(await this.#client.getChainId(), bscTestnet.id);
        assert(this.#sign, "Disposed signer");
        const raw = Uint8Array.from(await sign({ digest, permit }));
        assert(this.#sign, "Disposed signer");
        assert(raw.length === 3309 && ml_dsa65.verify(raw, hexToBytes(digest), this.#key), "Invalid ML-DSA-65 signature");
        const signature = concatHex([bytesToHex(this.#key), bytesToHex(raw)]);
        const wrapped = wrapTypedDataSignature({ ...data, signature });
        const calldata = encodeFunctionData({
            abi,
            functionName: "isValidSignature",
            args: [permitDigest, wrapped],
        });
        // Require a definitive result even when the SDK could defer an RPC error to the KMS.
        const result = await this.#client.call({ to: this.address, data: calldata, gas: 250000n });
        assert.equal(result.data, padHex("0x1626ba7e", { size: 32, dir: "right" }), "Wallet rejected the permit");
        assert(this.#sign, "Disposed signer");
        return { digest: permitDigest, signature: wrapped };
    }
    async signPrepared(prepared) {
        assert.equal(prepared.version, 2, "Direct signing requires Permit V2");
        assert.equal(getAddress(prepared.signerAddress), this.address);
        assert(prepared.delegatorAddress === undefined, "Expected a self permit");
        return this.#signPermit(prepared.eip712);
    }
    /** Grant and persist one self permit through the official SDK v4 signer path. */
    async grant(sdk) {
        assert(sdk.signer === this, "Configure this wallet as the SDK signer");
        await sdk.permits.grantPermit([this.contract]);
    }
}
