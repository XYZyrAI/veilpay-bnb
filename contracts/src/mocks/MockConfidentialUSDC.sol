// SPDX-License-Identifier: MIT
pragma solidity ^0.8.27;

import {FHE, ebool, euint64, externalEuint64} from "@fhevm/solidity/lib/FHE.sol";
import {ZamaMultiChainConfig} from "@fhevm/solidity/config/ZamaConfig.sol";
import {IERC7984Minimal} from "../interfaces/IERC7984Minimal.sol";

/// @title MockConfidentialUSDC
/// @notice Minimal ERC-7984-compatible mock token strictly for local Foundry (`@fhevm/forge`) tests.
///         Implements branchless balance checks, operator approvals, and per-handle FHE ACL rules
///         matching the live BSC Testnet `cUSDCMock` ABI surface.
contract MockConfidentialUSDC is ZamaMultiChainConfig, IERC7984Minimal {
    error ERC7984UnauthorizedSpender(address holder, address spender);
    error ERC7984InvalidReceiver(address receiver);
    error ERC7984InvalidSender(address sender);
    error ERC7984UnauthorizedUseOfEncryptedAmount(euint64 amount, address caller);

    event ConfidentialTransfer(address indexed from, address indexed to, euint64 indexed amount);
    event OperatorSet(address indexed holder, address indexed operator, uint48 until);

    string private _name;
    string private _symbol;
    uint8 private immutable _decimals;

    euint64 private _totalSupply;
    mapping(address account => euint64 balance) private _balances;
    mapping(address holder => mapping(address operator => uint48 until)) private _operators;

    constructor(string memory name_, string memory symbol_, uint8 decimals_) {
        _name = name_;
        _symbol = symbol_;
        _decimals = decimals_;
    }

    function name() external view returns (string memory) {
        return _name;
    }

    function symbol() external view returns (string memory) {
        return _symbol;
    }

    function decimals() external view returns (uint8) {
        return _decimals;
    }

    function underlying() external pure returns (address) {
        return address(0);
    }

    function rate() external pure returns (uint256) {
        return 1;
    }

    function confidentialTotalSupply() external view returns (euint64) {
        return _totalSupply;
    }

    function confidentialBalanceOf(address account) external view returns (euint64) {
        return _balances[account];
    }

    function isOperator(address holder, address spender) public view returns (bool) {
        return holder == spender || block.timestamp <= _operators[holder][spender];
    }

    function setOperator(address operator, uint48 until) external {
        _operators[msg.sender][operator] = until;
        emit OperatorSet(msg.sender, operator, until);
    }

    /// @notice Test-only helper to mint encrypted balance from a plaintext amount.
    function mint(address to, uint64 amount) external returns (euint64 transferred) {
        if (to == address(0)) revert ERC7984InvalidReceiver(to);
        transferred = FHE.asEuint64(amount);
        _totalSupply = FHE.isInitialized(_totalSupply) ? FHE.add(_totalSupply, transferred) : transferred;
        FHE.allowThis(_totalSupply);

        euint64 curTo = _balances[to];
        euint64 newTo = FHE.isInitialized(curTo) ? FHE.add(curTo, transferred) : transferred;
        _balances[to] = newTo;
        FHE.allowThis(newTo);
        FHE.allow(newTo, to);

        FHE.allowThis(transferred);
        FHE.allow(transferred, to);
        emit ConfidentialTransfer(address(0), to, transferred);
    }

    /// @notice Test-only stub matching IERC7984Minimal wrapper surface.
    function wrap(address to, uint256 amount) external returns (euint64) {
        require(amount <= type(uint64).max, "amount overflow");
        return this.mint(to, uint64(amount));
    }

    function confidentialTransfer(address to, euint64 amount) external returns (euint64 transferred) {
        if (!FHE.isSenderAllowed(amount)) revert ERC7984UnauthorizedUseOfEncryptedAmount(amount, msg.sender);
        transferred = _transfer(msg.sender, to, amount);
    }

    function confidentialTransfer(address to, externalEuint64 encryptedAmount, bytes calldata inputProof)
        external
        returns (euint64 transferred)
    {
        euint64 amount = FHE.fromExternal(encryptedAmount, inputProof);
        transferred = _transfer(msg.sender, to, amount);
    }

    function confidentialTransferFrom(address from, address to, euint64 amount) external returns (euint64 transferred) {
        if (!isOperator(from, msg.sender)) revert ERC7984UnauthorizedSpender(from, msg.sender);
        if (!FHE.isSenderAllowed(amount)) revert ERC7984UnauthorizedUseOfEncryptedAmount(amount, msg.sender);
        transferred = _transfer(from, to, amount);
    }

    function confidentialTransferFrom(
        address from,
        address to,
        externalEuint64 encryptedAmount,
        bytes calldata inputProof
    ) external returns (euint64 transferred) {
        if (!isOperator(from, msg.sender)) revert ERC7984UnauthorizedSpender(from, msg.sender);
        euint64 amount = FHE.fromExternal(encryptedAmount, inputProof);
        transferred = _transfer(from, to, amount);
    }

    function _transfer(address from, address to, euint64 amount) internal returns (euint64 transferred) {
        if (from == address(0)) revert ERC7984InvalidSender(from);
        if (to == address(0)) revert ERC7984InvalidReceiver(to);

        euint64 fromBal = _balances[from];
        if (!FHE.isInitialized(fromBal)) {
            transferred = FHE.asEuint64(0);
        } else {
            ebool hasEnough = FHE.le(amount, fromBal);
            transferred = FHE.select(hasEnough, amount, FHE.asEuint64(0));

            euint64 newFrom = FHE.sub(fromBal, transferred);
            _balances[from] = newFrom;
            FHE.allowThis(newFrom);
            FHE.allow(newFrom, from);
        }

        euint64 toBal = _balances[to];
        euint64 newTo = FHE.isInitialized(toBal) ? FHE.add(toBal, transferred) : transferred;
        _balances[to] = newTo;
        FHE.allowThis(newTo);
        FHE.allow(newTo, to);

        FHE.allowThis(transferred);
        FHE.allow(transferred, from);
        FHE.allow(transferred, to);

        emit ConfidentialTransfer(from, to, transferred);
    }
}
