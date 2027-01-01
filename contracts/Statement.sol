// SPDX-License-Identifier: MIT
pragma solidity 0.8.27;

import {FHE, ebool, euint64, euint128, externalEuint64} from "@fhevm/solidity/lib/FHE.sol";
import {ZamaBscConfig} from "@fhevm/solidity/config/ZamaConfig.sol";

/// @title Statement
/// @notice Turns private payments into one fact for one reader.
/// The caller picks payment amounts it may already use. The reader receives the
/// total, or only whether the total reaches a floor. The amounts stay private.
/// @dev Holds no funds, has no owner and no settings. Every call stands alone.
/// Access to a result cannot be taken back, which is how the Zama protocol works.
contract Statement is ZamaBscConfig {
    uint256 public constant MOST = 10;

    /// @param floor Zero when the result is a total, otherwise the amount compared against.
    event Proof(address indexed owner, address indexed viewer, bytes32 indexed result, uint128 floor, bytes32[] parts);

    error Parts();
    error Viewer();
    error Floor();

    /// @notice Lets `viewer` read the sum of `parts`, and nothing else.
    function total(bytes32[] calldata parts, address viewer) external returns (bytes32 result) {
        euint128 sum = _sum(parts, viewer);
        FHE.allowThis(sum);
        FHE.allow(sum, viewer);
        result = euint128.unwrap(sum);
        emit Proof(msg.sender, viewer, result, 0, parts);
    }

    /// @notice Lets `viewer` read only whether the sum of `parts` is `floor` or more.
    function atLeast(bytes32[] calldata parts, uint128 floor, address viewer) external returns (bytes32 result) {
        if (floor == 0) revert Floor();
        ebool reached = FHE.ge(_sum(parts, viewer), floor);
        FHE.allowThis(reached);
        FHE.allow(reached, viewer);
        result = ebool.unwrap(reached);
        emit Proof(msg.sender, viewer, result, floor, parts);
    }

    /// Strictly rising handles, so no payment counts twice. fromExternal refuses
    /// a handle the caller may not use and any type other than a payment amount.
    /// The sum has room for every possible total, so it cannot wrap around.
    function _sum(bytes32[] calldata parts, address viewer) private returns (euint128 sum) {
        if (viewer == address(0) || viewer == msg.sender) revert Viewer();
        if (parts.length == 0 || parts.length > MOST) revert Parts();
        bytes32 last;
        for (uint256 i; i < parts.length; ++i) {
            if (parts[i] <= last) revert Parts();
            last = parts[i];
            euint128 part = FHE.asEuint128(FHE.fromExternal(externalEuint64.wrap(last), ""));
            sum = i == 0 ? part : FHE.add(sum, part);
        }
    }
}
