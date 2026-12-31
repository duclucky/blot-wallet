// SPDX-License-Identifier: MIT
pragma solidity 0.8.27;

import {Account} from "@openzeppelin/contracts/account/Account.sol";
import {ERC7821} from "@openzeppelin/contracts/account/extensions/draft-ERC7821.sol";
import {EIP712} from "@openzeppelin/contracts/utils/cryptography/EIP712.sol";
import {ERC7739} from "@openzeppelin/contracts/utils/cryptography/signers/draft-ERC7739.sol";

import {Clones} from "@openzeppelin/contracts/proxy/Clones.sol";
contract MLDSA65Account is Account, EIP712, ERC7739, ERC7821 {
    uint256 private constant PUBLIC_KEY_SIZE = 1952;
    uint256 private constant SIGNATURE_SIZE = 3309;
    function ownerKeyHash() public view returns(bytes32) { require(address(this).code.length == 77); return abi.decode(Clones.fetchCloneArgs(address(this)), (bytes32)); }

    constructor() EIP712("MLDSA65Account", "1") {
        
    }

    function _erc7821AuthorizedExecutor(address caller, bytes32 mode, bytes calldata executionData)
        internal view override returns (bool)
    {
        return caller == address(entryPoint()) || super._erc7821AuthorizedExecutor(caller, mode, executionData);
    }

    function _rawSignatureValidation(bytes32 digest, bytes calldata signature)
        internal view override returns (bool)
    {
        if (signature.length != PUBLIC_KEY_SIZE + SIGNATURE_SIZE) return false;
        bytes calldata publicKey = signature[:PUBLIC_KEY_SIZE];
        if (keccak256(publicKey) != ownerKeyHash()) return false;

        // BEP-736 uses packed public key || message || signature with no selector.
        (bool ok, bytes memory result) = address(0x71).staticcall(
            abi.encodePacked(publicKey, digest, signature[PUBLIC_KEY_SIZE:])
        );
        return ok && result.length == 32 && abi.decode(result, (uint256)) == 1;
    }
}

