// SPDX-License-Identifier: MIT
pragma solidity ^0.8.27;

import {euint64, externalEuint64} from "encrypted-types/EncryptedTypes.sol";

/// @title IERC7984Minimal
/// @notice Minimal ERC-7984 confidential fungible token interface verified against the live
///         BSC Testnet `cUSDCMock` implementation (`0xc2200ccdb8900a7678f0223528536332c2496795`,
///         behind EIP-1967 proxy `0xbD875FBC6048461f703691793049Da082CeF9e78`).
/// @dev    In Solidity ABI encoding, `euint64` and `externalEuint64` both encode as `bytes32`.
interface IERC7984Minimal {
    /// @notice Transfers a caller-authorized encrypted handle `amount` to `to`.
    ///         Caller must grant `FHE.allowTransient(amount, address(token))` beforehand.
    function confidentialTransfer(address to, euint64 amount) external returns (euint64 transferred);

    /// @notice Transfers a client-encrypted input handle + proof to `to`.
    function confidentialTransfer(address to, externalEuint64 encryptedAmount, bytes calldata inputProof)
        external
        returns (euint64 transferred);

    /// @notice Transfers a caller-authorized encrypted handle `amount` from `from` to `to`.
    ///         Requires `isOperator(from, msg.sender) == true` and transient ACL on `amount`.
    function confidentialTransferFrom(address from, address to, euint64 amount)
        external
        returns (euint64 transferred);

    /// @notice Transfers a client-encrypted input handle + proof from `from` to `to`.
    function confidentialTransferFrom(
        address from,
        address to,
        externalEuint64 encryptedAmount,
        bytes calldata inputProof
    ) external returns (euint64 transferred);

    /// @notice Returns the encrypted balance handle for `account`.
    function confidentialBalanceOf(address account) external view returns (euint64);

    /// @notice Returns the encrypted total supply handle.
    function confidentialTotalSupply() external view returns (euint64);

    /// @notice Checks whether `spender` is an active operator for `holder`.
    function isOperator(address holder, address spender) external view returns (bool);

    /// @notice Grants or revokes `operator` approval until unix timestamp `until`.
    function setOperator(address operator, uint48 until) external;

    /// @notice Returns the underlying ERC-20 token address (if wrapped ERC-7984 token).
    function underlying() external view returns (address);

    /// @notice Returns the conversion rate between underlying and confidential token.
    function rate() external view returns (uint256);

    /// @notice Wraps `amount` of underlying ERC-20 into confidential tokens for `to`.
    function wrap(address to, uint256 amount) external returns (euint64);

    /// @notice Token metadata.
    /// @dev    `confidentialProtocolId()` is intentionally inherited directly from `ZamaMultiChainConfig`
    ///         (which is non-virtual) so mocks implementing this interface do not hit override conflicts.
    function name() external view returns (string memory);
    function symbol() external view returns (string memory);
    function decimals() external view returns (uint8);
}
