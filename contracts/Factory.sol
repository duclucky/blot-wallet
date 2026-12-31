// SPDX-License-Identifier: MIT
pragma solidity 0.8.27;
import {MLDSA65Account, Clones} from "PQAccount.sol";

/// @dev No registry of beneficiaries, initializer, asset custody, admin or upgrade entry point.
contract DirectFactory {
    address public immutable implementation;
    event Created(address indexed account, bytes32 indexed keyHash);
    constructor() {
        require(block.chainid == 97);
        implementation = address(new MLDSA65Account());
    }
    function predict(bytes32 keyHash) public view returns(address) {
        return Clones.predictDeterministicAddressWithImmutableArgs(implementation,abi.encode(keyHash),bytes32(0));
    }
    function create(bytes32 keyHash) external returns (address account) {
        require(keyHash != bytes32(0) && implementation.code.length != 0);
        account = predict(keyHash);
        if (account.code.length == 0) {
            require(account == Clones.cloneDeterministicWithImmutableArgs(implementation,abi.encode(keyHash),bytes32(0)));
            emit Created(account,keyHash);
        }
        require(MLDSA65Account(payable(account)).ownerKeyHash()==keyHash);
    }
}
