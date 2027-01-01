// SPDX-License-Identifier: MIT
pragma solidity 0.8.27;

import {FheType} from "@fhevm/solidity/lib/FheType.sol";

// Test doubles only, never deployed. They keep plain numbers where Zama keeps
// ciphertexts, and apply the same access rules, so arithmetic and refusals can
// be checked without a network.
contract MockACL {
    mapping(bytes32 => mapping(address => bool)) public persistAllowed;
    mapping(bytes32 => mapping(address => bool)) transient_;
    address constant EXECUTOR = 0x24f6bBCd97E2FE90E43cb9C32B89A9828d8Ece08;

    error SenderNotAllowed(address sender);

    function give(bytes32 handle, address account) external {
        persistAllowed[handle][account] = true;
    }

    function isAllowed(bytes32 handle, address account) public view returns (bool) {
        return persistAllowed[handle][account] || transient_[handle][account];
    }

    function allow(bytes32 handle, address account) external {
        if (!isAllowed(handle, msg.sender)) revert SenderNotAllowed(msg.sender);
        persistAllowed[handle][account] = true;
    }

    function allowTransient(bytes32 handle, address account) external {
        if (msg.sender != EXECUTOR && !isAllowed(handle, msg.sender)) revert SenderNotAllowed(msg.sender);
        transient_[handle][account] = true;
    }
}

contract MockExecutor {
    MockACL constant ACL = MockACL(0x9Adac873Ae2f737AF011f0778305Cff0B220ac36);
    mapping(bytes32 => uint256) public clear;
    uint256 count;

    error NotAllowed(bytes32 handle);
    error WrongType(bytes32 handle);

    function put(bytes32 handle, uint256 value) external {
        clear[handle] = value;
    }

    function checkHandleType(bytes32 handle, FheType expected) public pure {
        if (uint8(handle[30]) != uint8(expected)) revert WrongType(handle);
    }

    function cast(bytes32 a, FheType to) external returns (bytes32) {
        _use(a);
        return _new(clear[a], to);
    }

    function fheAdd(bytes32 a, bytes32 b, bytes1 scalar) external returns (bytes32) {
        _use(a);
        require(scalar == 0);
        _use(b);
        checkHandleType(b, FheType(uint8(a[30])));
        return _new(clear[a] + clear[b], FheType(uint8(a[30])));
    }

    function fheGe(bytes32 a, bytes32 b, bytes1 scalar) external returns (bytes32) {
        _use(a);
        require(scalar == 0x01);
        return _new(clear[a] >= uint256(b) ? 1 : 0, FheType.Bool);
    }

    function _use(bytes32 a) private view {
        if (!ACL.isAllowed(a, msg.sender)) revert NotAllowed(a);
    }

    function _new(uint256 value, FheType kind) private returns (bytes32 handle) {
        handle = bytes32((uint256(keccak256(abi.encode(++count))) & ~uint256(0xffff)) | (uint256(uint8(kind)) << 8));
        clear[handle] = value;
        ACL.allowTransient(handle, msg.sender);
    }
}

/// A plain caller, so tests can act as an account that groups several calls.
contract MockAccount {
    struct Call { address target; bytes data; }

    function run(Call[] calldata calls) external returns (bytes memory last) {
        for (uint256 i; i < calls.length; ++i) {
            bool ok;
            (ok, last) = calls[i].target.call(calls[i].data);
            if (!ok) assembly { revert(add(last, 32), mload(last)) }
        }
    }
}
