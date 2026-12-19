// SPDX-License-Identifier: MIT
pragma solidity ^0.8.27;

import {FHE, ebool, euint64, externalEuint64} from "@fhevm/solidity/lib/FHE.sol";
import {ZamaMultiChainConfig} from "@fhevm/solidity/config/ZamaConfig.sol";
import {IERC7984Minimal} from "./interfaces/IERC7984Minimal.sol";

/// @title VeilPayVault
/// @notice Confidential corporate payroll, encrypted budget-cap enforcement, selective compliance
///         disclosure, and confidential vendor milestone escrow built on Zama FHEVM and ERC-7984.
///
/// @dev CONFIDENTIALITY MODEL (What stays encrypted & who can decrypt it):
///      - **Encrypted on-chain (`euint64` ciphertext handles):**
///          * `_treasuryBalance`: uncommitted liquidity held by the vault.
///            Decryptable by: `owner` (and `auditor` only if explicitly granted via `grantAuditorTreasuryAccess`).
///          * `_budgetCap`: active payroll spending limit for `currentPeriod`.
///            Decryptable by: `owner` (and `auditor` only if explicitly granted via `grantAuditorTreasuryAccess`).
///          * `_periodSpent[periodId]`: aggregate payroll disbursed in `periodId`.
///            Decryptable by: `owner`, and `auditor` (when `autoShareAggregate` is enabled or explicitly granted).
///            Individual salaries are NOT exposed by revealing `_periodSpent`.
///          * `_runPayslips[runId][recipient]`: exact amount transferred to `recipient` in `runId`.
///            Decryptable by: `recipient`, `owner`, and any third-party verifier explicitly granted by
///            `recipient.sharePayslipWith(runId, verifier)` (or `owner.grantAuditorRecipientAccess` for tax audit).
///          * `_employeeLastPay[recipient]` / `_employeeTotalPaid[recipient]`: recipient's latest & cumulative pay.
///            Decryptable by: `recipient` and `owner` (and verifier if recipient calls `shareTotalPaidWith`).
///          * `_escrows[escrowId].amount` / `_escrowTotalLocked`: vendor escrow amount & aggregate locked total.
///            Decryptable by: `owner` and `escrow.vendor` (`_escrowTotalLocked`: `owner` only unless granted).
///      - **Public on-chain (non-monetary metadata):**
///          * Treasury owner address, auditor address, `currentPeriod`, `runId`, `escrowId`, timestamps,
///            recipient/vendor addresses, batch headcount, keccak256 `memoRoot` / `milestoneHash`, escrow deadline & status.
///          * All events emit ciphertext handles (`bytes32`) and hashes ONLY — zero plaintext amounts.
///      - **Revocation caveat (Zama FHEVM ACL):**
///          * On FHEVM, ACL grants on already-created ciphertext handles are permanent on-chain.
///            Calling `revokeAuditor()` prevents the former auditor from decrypting any *future*
///            period totals or treasury updates (new handles created after revocation).
///      - **Branchless anti-leakage execution:**
///          * Payroll and escrow budget checks NEVER revert on insufficient balance or exceeded cap.
///            Instead, `FHE.select(canPay, requested, 0)` silently zeroes the payout so observers cannot
///            infer the treasury balance or budget cap via revert side channels.
contract VeilPayVault is ZamaMultiChainConfig {
    // -------------------------------------------------------------------------
    // Constants & Types
    // -------------------------------------------------------------------------

    /// @notice Maximum recipients processed in a single payroll transaction.
    ///         Sized against Zama FHEVM's real 5,000,000 sequential HCU depth limit
    ///         and 20,000,000 per-tx HCU limit (~630k depth HCU / ~985k tx HCU per recipient).
    uint256 public constant MAX_BATCH_SIZE = 7;

    enum EscrowStatus {
        None,
        Active,
        Released,
        Refunded
    }

    struct PayrollRun {
        uint256 periodId;
        uint64 timestamp;
        uint16 headcount;
        bytes32 memoRoot;
    }

    struct Escrow {
        address vendor;
        euint64 amount;
        uint64 deadline;
        bytes32 milestoneHash;
        EscrowStatus status;
    }

    // -------------------------------------------------------------------------
    // Custom Errors
    // -------------------------------------------------------------------------

    error Unauthorized();
    error ZeroAddress();
    error InvalidRecipient(address recipient);
    error DuplicateRecipient(address recipient);
    error EmptyBatch();
    error BatchTooLarge(uint256 length, uint256 maxAllowed);
    error LengthMismatch();
    error InvalidDeadline(uint64 deadline, uint256 currentTimestamp);
    error EscrowNotActive(uint256 escrowId, EscrowStatus status);
    error EscrowNotExpired(uint256 escrowId, uint64 deadline, uint256 currentTimestamp);
    error PayslipNotFound(uint256 runId, address recipient);
    error ValueNotInitialized();
    error AuditorNotSet();
    error ReentrancyDetected();
    error OperatorNotApproved(address holder, address operator);

    // -------------------------------------------------------------------------
    // Events (Privacy-preserving: handles & hashes only, zero plaintext amounts)
    // -------------------------------------------------------------------------

    event OwnershipTransferStarted(address indexed currentOwner, address indexed pendingOwner);
    event OwnershipTransferred(address indexed previousOwner, address indexed newOwner);
    event AuditorUpdated(address indexed previousAuditor, address indexed newAuditor, bool autoShareAggregate);
    event AuditorPeriodAccessGranted(address indexed auditor, uint256 indexed periodId, bytes32 totalHandle);
    event AuditorTreasuryAccessGranted(address indexed auditor, bytes32 treasuryHandle, bytes32 budgetCapHandle);
    event AuditorRecipientAccessGranted(
        address indexed auditor, uint256 indexed runId, address indexed recipient, bytes32 payslipHandle
    );
    event PayslipShared(
        address indexed recipient, uint256 indexed runId, address indexed verifier, bytes32 payslipHandle
    );
    event TotalPaidShared(address indexed recipient, address indexed verifier, bytes32 totalHandle);

    event TreasuryFunded(address indexed funder, bytes32 transferredHandle, bytes32 newBalanceHandle);
    event BudgetCapUpdated(uint256 indexed periodId, bytes32 budgetCapHandle);
    event PeriodAdvanced(uint256 indexed newPeriodId, bytes32 budgetCapHandle);
    event PayrollBatchExecuted(
        uint256 indexed runId,
        uint256 indexed periodId,
        uint16 headcount,
        bytes32 memoRoot,
        bytes32 periodSpentHandle
    );
    event PayslipIssued(
        uint256 indexed runId, uint256 indexed periodId, address indexed recipient, bytes32 amountHandle, bytes32 memoHash
    );

    event EscrowCreated(
        uint256 indexed escrowId,
        address indexed vendor,
        uint64 deadline,
        bytes32 milestoneHash,
        bytes32 amountHandle
    );
    event EscrowReleased(uint256 indexed escrowId, address indexed vendor, bytes32 transferredHandle);
    event EscrowRefunded(uint256 indexed escrowId, address indexed vendor, bytes32 refundedHandle);

    // -------------------------------------------------------------------------
    // Immutable & State Variables
    // -------------------------------------------------------------------------

    /// @notice ERC-7984 confidential settlement token (e.g., BSC Testnet `cUSDCMock`).
    IERC7984Minimal public immutable token;

    /// @notice Treasury owner (deployer initially; supports two-step transfer).
    address public owner;

    /// @notice Pending owner for two-step ownership handoff.
    address public pendingOwner;

    /// @notice Optional compliance/tax auditor address (`address(0)` when unset).
    address public auditor;

    /// @notice When true and `auditor != address(0)`, newly updated `_periodSpent` handles are
    ///         automatically ACL-granted to `auditor` (aggregate totals only, never salaries).
    bool public autoShareAggregate;

    /// @notice Active payroll accounting period (starts at 1).
    uint256 public currentPeriod;

    /// @notice Next sequential payroll run identifier (starts at 1).
    uint256 public nextRunId;

    /// @notice Next sequential vendor escrow identifier (starts at 1).
    uint256 public nextEscrowId;

    /// @notice True once an encrypted budget cap has been configured for the active period.
    bool public hasBudgetCap;

    // Reentrancy guard lock (1 = unlocked, 2 = locked)
    uint256 private _lockStatus;

    // Encrypted transient batch accumulator stored only during `executePayrollBatch`
    // (avoiding extra stack slots under `via_ir = false` while keeping minimal HCU depth).
    euint64 private _activeAvailable;
    euint64 private _activeBatchTotal;

    // Encrypted vault accounting (private storage — getter functions return handles only)
    euint64 private _treasuryBalance;
    euint64 private _budgetCap;
    euint64 private _escrowTotalLocked;

    mapping(uint256 periodId => euint64 spent) private _periodSpent;
    mapping(uint256 runId => PayrollRun metadata) private _payrollRuns;
    mapping(uint256 runId => mapping(address recipient => euint64 amount)) private _runPayslips;
    mapping(address recipient => euint64 amount) private _employeeLastPay;
    mapping(address recipient => euint64 amount) private _employeeTotalPaid;
    mapping(uint256 escrowId => Escrow escrow) private _escrows;

    // -------------------------------------------------------------------------
    // Modifiers
    // -------------------------------------------------------------------------

    modifier onlyOwner() {
        if (msg.sender != owner) revert Unauthorized();
        _;
    }

    modifier nonReentrant() {
        if (_lockStatus == 2) revert ReentrancyDetected();
        _lockStatus = 2;
        _;
        _lockStatus = 1;
    }

    // -------------------------------------------------------------------------
    // Constructor
    // -------------------------------------------------------------------------

    /// @param token_ ERC-7984 confidential token address (e.g., `cUSDCMock` on BSC Testnet).
    /// @param initialOwner_ Initial treasury owner (`msg.sender` if deploying directly).
    constructor(address token_, address initialOwner_) {
        if (token_ == address(0) || initialOwner_ == address(0)) revert ZeroAddress();
        token = IERC7984Minimal(token_);
        owner = initialOwner_;
        currentPeriod = 1;
        nextRunId = 1;
        nextEscrowId = 1;
        _lockStatus = 1;

        emit OwnershipTransferred(address(0), initialOwner_);
    }

    // -------------------------------------------------------------------------
    // Ownership & Auditor Governance
    // -------------------------------------------------------------------------

    /// @notice Initiates a two-step ownership transfer.
    function transferOwnership(address newOwner) external onlyOwner {
        if (newOwner == address(0)) revert ZeroAddress();
        pendingOwner = newOwner;
        emit OwnershipTransferStarted(owner, newOwner);
    }

    /// @notice Completes a pending two-step ownership transfer.
    function acceptOwnership() external {
        if (msg.sender != pendingOwner) revert Unauthorized();
        address prev = owner;
        owner = msg.sender;
        pendingOwner = address(0);
        // Re-grant current aggregate handles to the new owner for operational continuity.
        if (FHE.isInitialized(_treasuryBalance)) FHE.allow(_treasuryBalance, owner);
        if (FHE.isInitialized(_budgetCap)) FHE.allow(_budgetCap, owner);
        if (FHE.isInitialized(_escrowTotalLocked)) FHE.allow(_escrowTotalLocked, owner);
        euint64 curSpent = _periodSpent[currentPeriod];
        if (FHE.isInitialized(curSpent)) FHE.allow(curSpent, owner);

        emit OwnershipTransferred(prev, owner);
    }

    /// @notice Configures the designated compliance auditor without exposing individual salaries.
    /// @param newAuditor Auditor address (non-zero; use `revokeAuditor()` to clear).
    /// @param autoShareAggregate_ If true, future `_periodSpent` handles are ACL-granted to `newAuditor`.
    function setAuditor(address newAuditor, bool autoShareAggregate_) external onlyOwner {
        if (newAuditor == address(0)) revert ZeroAddress();
        address prev = auditor;
        auditor = newAuditor;
        autoShareAggregate = autoShareAggregate_;
        emit AuditorUpdated(prev, newAuditor, autoShareAggregate_);
    }

    /// @notice Clears the auditor and stops future handle ACL grants.
    /// @dev Previously granted historical ciphertext handles remain decryptable by the prior auditor.
    function revokeAuditor() external onlyOwner {
        address prev = auditor;
        auditor = address(0);
        autoShareAggregate = false;
        emit AuditorUpdated(prev, address(0), false);
    }

    /// @notice Grants the active auditor decryption rights over a specific period's aggregate total ONLY.
    function grantAuditorPeriodAccess(uint256 periodId) external onlyOwner {
        address aud = auditor;
        if (aud == address(0)) revert AuditorNotSet();
        euint64 total = _periodSpent[periodId];
        if (!FHE.isInitialized(total)) revert ValueNotInitialized();
        FHE.allow(total, aud);
        emit AuditorPeriodAccessGranted(aud, periodId, euint64.unwrap(total));
    }

    /// @notice Grants the active auditor decryption rights over current treasury balance and budget cap.
    function grantAuditorTreasuryAccess() external onlyOwner {
        address aud = auditor;
        if (aud == address(0)) revert AuditorNotSet();
        bytes32 treasuryHandle;
        bytes32 capHandle;
        if (FHE.isInitialized(_treasuryBalance)) {
            FHE.allow(_treasuryBalance, aud);
            treasuryHandle = euint64.unwrap(_treasuryBalance);
        }
        if (FHE.isInitialized(_budgetCap)) {
            FHE.allow(_budgetCap, aud);
            capHandle = euint64.unwrap(_budgetCap);
        }
        emit AuditorTreasuryAccessGranted(aud, treasuryHandle, capHandle);
    }

    /// @notice Explicitly discloses one employee's payslip handle in `runId` to the active auditor.
    /// @dev Never called automatically during payroll — intended only for formal compliance inquiries.
    function grantAuditorRecipientAccess(uint256 runId, address recipient) external onlyOwner {
        address aud = auditor;
        if (aud == address(0)) revert AuditorNotSet();
        euint64 payslip = _runPayslips[runId][recipient];
        if (!FHE.isInitialized(payslip)) revert PayslipNotFound(runId, recipient);
        FHE.allow(payslip, aud);
        emit AuditorRecipientAccessGranted(aud, runId, recipient, euint64.unwrap(payslip));
    }

    // -------------------------------------------------------------------------
    // Employee Selective Income Disclosure
    // -------------------------------------------------------------------------

    /// @notice Allows an employee/vendor to selectively prove one run's payslip to a verifier
    ///         (e.g., landlord, lender, or accountant) without exposing other runs or total wealth.
    function sharePayslipWith(uint256 runId, address verifier) external {
        if (verifier == address(0)) revert ZeroAddress();
        euint64 payslip = _runPayslips[runId][msg.sender];
        if (!FHE.isInitialized(payslip)) revert PayslipNotFound(runId, msg.sender);
        FHE.allow(payslip, verifier);
        emit PayslipShared(msg.sender, runId, verifier, euint64.unwrap(payslip));
    }

    /// @notice Allows an employee/vendor to selectively share their cumulative earned total with a verifier.
    function shareTotalPaidWith(address verifier) external {
        if (verifier == address(0)) revert ZeroAddress();
        euint64 total = _employeeTotalPaid[msg.sender];
        if (!FHE.isInitialized(total)) revert ValueNotInitialized();
        FHE.allow(total, verifier);
        emit TotalPaidShared(msg.sender, verifier, euint64.unwrap(total));
    }

    // -------------------------------------------------------------------------
    // Treasury Funding & Budget Cap Management
    // -------------------------------------------------------------------------

    /// @notice Pulls confidential ERC-7984 tokens from `msg.sender` into the vault treasury.
    /// @dev Caller must first approve this vault via `token.setOperator(address(vault), until)`.
    ///      Uses the actual `transferred` return handle from ERC-7984 (never trusts requested input).
    function fundTreasury(externalEuint64 encryptedAmount, bytes calldata inputProof)
        external
        nonReentrant
        returns (euint64 transferred)
    {
        if (!token.isOperator(msg.sender, address(this))) {
            revert OperatorNotApproved(msg.sender, address(this));
        }

        euint64 amount = FHE.fromExternal(encryptedAmount, inputProof);
        FHE.allowTransient(amount, address(token));
        transferred = token.confidentialTransferFrom(msg.sender, address(this), amount);

        euint64 newBal = FHE.isInitialized(_treasuryBalance) ? FHE.add(_treasuryBalance, transferred) : transferred;
        _treasuryBalance = newBal;
        FHE.allowThis(newBal);
        FHE.allow(newBal, owner);

        // Sender gets a receipt handle for their deposit only (NOT the aggregate treasury balance).
        FHE.allow(transferred, msg.sender);
        FHE.allow(transferred, owner);

        emit TreasuryFunded(msg.sender, euint64.unwrap(transferred), euint64.unwrap(newBal));
    }

    /// @notice Sets or updates the encrypted payroll spending cap for the active period.
    function setBudgetCap(externalEuint64 encryptedCap, bytes calldata inputProof) external onlyOwner {
        euint64 cap = FHE.fromExternal(encryptedCap, inputProof);
        _budgetCap = cap;
        hasBudgetCap = true;
        FHE.allowThis(cap);
        FHE.allow(cap, owner);
        emit BudgetCapUpdated(currentPeriod, euint64.unwrap(cap));
    }

    /// @notice Starts a new accounting period with a fresh encrypted budget cap and zeroed spend.
    function advancePeriod(externalEuint64 newEncryptedCap, bytes calldata inputProof)
        external
        onlyOwner
        returns (uint256 newPeriodId)
    {
        newPeriodId = currentPeriod + 1;
        currentPeriod = newPeriodId;

        euint64 cap = FHE.fromExternal(newEncryptedCap, inputProof);
        _budgetCap = cap;
        hasBudgetCap = true;
        FHE.allowThis(cap);
        FHE.allow(cap, owner);

        euint64 freshSpent = FHE.asEuint64(0);
        _periodSpent[newPeriodId] = freshSpent;
        FHE.allowThis(freshSpent);
        FHE.allow(freshSpent, owner);
        if (autoShareAggregate && auditor != address(0)) {
            FHE.allow(freshSpent, auditor);
        }

        emit PeriodAdvanced(newPeriodId, euint64.unwrap(cap));
    }

    // -------------------------------------------------------------------------
    // Branchless Confidential Batch Payroll
    // -------------------------------------------------------------------------

    /// @notice Disburses a confidential payroll batch in a single transaction.
    /// @dev For every recipient, validates both remaining uncommitted treasury balance AND active
    ///      period budget cap (with uint64 overflow protection) **branchlessly** via `FHE.select`.
    ///      Over-budget items silently transfer `0` instead of reverting, preventing cap leakage.
    ///      Uses the actual ERC-7984 `transferred` handle for all internal state updates.
    function executePayrollBatch(
        address[] calldata recipients,
        externalEuint64[] calldata encryptedAmounts,
        bytes[] calldata inputProofs,
        bytes32[] calldata memoHashes
    ) external onlyOwner nonReentrant returns (uint256 runId) {
        if (recipients.length == 0) revert EmptyBatch();
        if (recipients.length > MAX_BATCH_SIZE) revert BatchTooLarge(recipients.length, MAX_BATCH_SIZE);
        if (
            encryptedAmounts.length != recipients.length || inputProofs.length != recipients.length
                || memoHashes.length != recipients.length
        ) {
            revert LengthMismatch();
        }

        _validateBatchRecipients(recipients);

        runId = nextRunId++;
        _initBatchHeadroom();

        bytes32 rollingMemoHash;
        for (uint256 i = 0; i < recipients.length; ++i) {
            rollingMemoHash = keccak256(abi.encodePacked(rollingMemoHash, recipients[i], memoHashes[i]));
            _processPayrollItem(runId, recipients[i], encryptedAmounts[i], inputProofs[i], memoHashes[i]);
        }

        euint64 finalSpent = _finalizeBatchAccounting();

        _payrollRuns[runId] = PayrollRun({
            periodId: currentPeriod,
            timestamp: uint64(block.timestamp),
            headcount: uint16(recipients.length),
            memoRoot: rollingMemoHash
        });

        emit PayrollBatchExecuted(
            runId, currentPeriod, uint16(recipients.length), rollingMemoHash, euint64.unwrap(finalSpent)
        );
    }

    function _initBatchHeadroom() private {
        euint64 zero = FHE.asEuint64(0);
        euint64 remTreasury = FHE.isInitialized(_treasuryBalance) ? _treasuryBalance : zero;
        euint64 curSpent = FHE.isInitialized(_periodSpent[currentPeriod]) ? _periodSpent[currentPeriod] : zero;

        if (hasBudgetCap) {
            euint64 capRemaining =
                FHE.select(FHE.le(curSpent, _budgetCap), FHE.sub(_budgetCap, curSpent), zero);
            _activeAvailable = FHE.min(remTreasury, capRemaining);
        } else {
            _activeAvailable = remTreasury;
        }
        _treasuryBalance = remTreasury;
        _periodSpent[currentPeriod] = curSpent;
        _activeBatchTotal = zero;
    }

    function _finalizeBatchAccounting() private returns (euint64 finalSpent) {
        euint64 batchTotal = _activeBatchTotal;
        euint64 finalTreasury = FHE.sub(_treasuryBalance, batchTotal);
        finalSpent = FHE.add(_periodSpent[currentPeriod], batchTotal);

        _treasuryBalance = finalTreasury;
        FHE.allowThis(finalTreasury);
        FHE.allow(finalTreasury, owner);

        _periodSpent[currentPeriod] = finalSpent;
        FHE.allowThis(finalSpent);
        FHE.allow(finalSpent, owner);
        if (autoShareAggregate && auditor != address(0)) {
            FHE.allow(finalSpent, auditor);
        }

        // Clear transient batch slots so stale handles never linger in storage.
        _activeAvailable = euint64.wrap(bytes32(0));
        _activeBatchTotal = euint64.wrap(bytes32(0));
    }

    function _validateBatchRecipients(address[] calldata recipients) private view {
        uint256 len = recipients.length;
        for (uint256 i = 0; i < len; ++i) {
            address r = recipients[i];
            if (r == address(0) || r == address(this)) revert InvalidRecipient(r);
            for (uint256 j = i + 1; j < len; ++j) {
                if (recipients[j] == r) revert DuplicateRecipient(r);
            }
        }
    }

    function _processPayrollItem(
        uint256 runId,
        address recipient,
        externalEuint64 encryptedAmount,
        bytes calldata inputProof,
        bytes32 memoHash
    ) private {
        euint64 requested = FHE.fromExternal(encryptedAmount, inputProof);
        euint64 avail = _activeAvailable;
        euint64 desiredPay = FHE.select(FHE.le(requested, avail), requested, FHE.asEuint64(0));

        // Real ERC-7984 confidential transfer; never trust requested amount blindly.
        FHE.allowTransient(desiredPay, address(token));
        euint64 transferred = token.confidentialTransfer(recipient, desiredPay);

        // Single-variable headroom decrement (zero overflow risk, shallowest FHE circuit depth).
        _activeAvailable = FHE.sub(avail, transferred);
        _activeBatchTotal = FHE.add(_activeBatchTotal, transferred);

        _recordPayslip(runId, currentPeriod, recipient, transferred, memoHash);
    }

    function _recordPayslip(
        uint256 runId,
        uint256 periodId,
        address recipient,
        euint64 transferred,
        bytes32 memoHash
    ) private {
        _runPayslips[runId][recipient] = transferred;
        FHE.allowThis(transferred);
        FHE.allow(transferred, recipient);
        FHE.allow(transferred, owner);

        _employeeLastPay[recipient] = transferred;

        euint64 prevTotal = _employeeTotalPaid[recipient];
        euint64 newTotal = FHE.isInitialized(prevTotal) ? FHE.add(prevTotal, transferred) : transferred;
        _employeeTotalPaid[recipient] = newTotal;
        FHE.allowThis(newTotal);
        FHE.allow(newTotal, recipient);
        FHE.allow(newTotal, owner);

        emit PayslipIssued(runId, periodId, recipient, euint64.unwrap(transferred), memoHash);
    }

    // -------------------------------------------------------------------------
    // Confidential Vendor Milestone Escrow
    // -------------------------------------------------------------------------

    /// @notice Locks an encrypted amount from uncommitted treasury liquidity for a vendor milestone.
    /// @dev Branchlessly reserves `0` if uncommitted treasury balance is insufficient (no revert leak).
    ///      Both `owner` and `vendor` can decrypt the locked handle to confirm funding off-chain.
    function createEscrow(
        address vendor,
        externalEuint64 encryptedAmount,
        bytes calldata inputProof,
        uint64 deadline,
        bytes32 milestoneHash
    ) external onlyOwner nonReentrant returns (uint256 escrowId) {
        if (vendor == address(0) || vendor == address(this)) revert InvalidRecipient(vendor);
        if (deadline <= block.timestamp) revert InvalidDeadline(deadline, block.timestamp);

        euint64 requested = FHE.fromExternal(encryptedAmount, inputProof);
        euint64 curTreasury = FHE.isInitialized(_treasuryBalance) ? _treasuryBalance : FHE.asEuint64(0);
        ebool canLock = FHE.le(requested, curTreasury);
        euint64 lockedAmount = FHE.select(canLock, requested, FHE.asEuint64(0));

        euint64 newTreasury = FHE.sub(curTreasury, lockedAmount);
        _treasuryBalance = newTreasury;
        FHE.allowThis(newTreasury);
        FHE.allow(newTreasury, owner);

        euint64 newTotalLocked =
            FHE.isInitialized(_escrowTotalLocked) ? FHE.add(_escrowTotalLocked, lockedAmount) : lockedAmount;
        _escrowTotalLocked = newTotalLocked;
        FHE.allowThis(newTotalLocked);
        FHE.allow(newTotalLocked, owner);

        FHE.allowThis(lockedAmount);
        FHE.allow(lockedAmount, owner);
        FHE.allow(lockedAmount, vendor);

        escrowId = nextEscrowId++;
        _escrows[escrowId] = Escrow({
            vendor: vendor,
            amount: lockedAmount,
            deadline: deadline,
            milestoneHash: milestoneHash,
            status: EscrowStatus.Active
        });

        emit EscrowCreated(escrowId, vendor, deadline, milestoneHash, euint64.unwrap(lockedAmount));
    }

    /// @notice Releases an active vendor milestone escrow, transferring `cUSDCMock` to the vendor.
    function releaseEscrow(uint256 escrowId) external onlyOwner nonReentrant returns (euint64 transferred) {
        Escrow storage esc = _escrows[escrowId];
        if (esc.status != EscrowStatus.Active) revert EscrowNotActive(escrowId, esc.status);

        address vendor = esc.vendor;
        euint64 lockedAmount = esc.amount;
        esc.status = EscrowStatus.Released;

        FHE.allowTransient(lockedAmount, address(token));
        transferred = token.confidentialTransfer(vendor, lockedAmount);

        euint64 curLocked = _escrowTotalLocked;
        ebool safeSub = FHE.le(transferred, curLocked);
        euint64 newLocked = FHE.sub(curLocked, FHE.select(safeSub, transferred, curLocked));
        _escrowTotalLocked = newLocked;
        FHE.allowThis(newLocked);
        FHE.allow(newLocked, owner);

        FHE.allowThis(transferred);
        FHE.allow(transferred, owner);
        FHE.allow(transferred, vendor);

        emit EscrowReleased(escrowId, vendor, euint64.unwrap(transferred));
    }

    /// @notice Refunds an expired active escrow back into uncommitted treasury liquidity.
    function refundEscrow(uint256 escrowId) external onlyOwner nonReentrant {
        Escrow storage esc = _escrows[escrowId];
        if (esc.status != EscrowStatus.Active) revert EscrowNotActive(escrowId, esc.status);
        if (block.timestamp < esc.deadline) revert EscrowNotExpired(escrowId, esc.deadline, block.timestamp);

        address vendor = esc.vendor;
        euint64 lockedAmount = esc.amount;
        esc.status = EscrowStatus.Refunded;

        euint64 curLocked = _escrowTotalLocked;
        ebool safeSub = FHE.le(lockedAmount, curLocked);
        euint64 actualRefund = FHE.select(safeSub, lockedAmount, curLocked);

        euint64 newLocked = FHE.sub(curLocked, actualRefund);
        _escrowTotalLocked = newLocked;
        FHE.allowThis(newLocked);
        FHE.allow(newLocked, owner);

        euint64 newTreasury = FHE.isInitialized(_treasuryBalance) ? FHE.add(_treasuryBalance, actualRefund) : actualRefund;
        _treasuryBalance = newTreasury;
        FHE.allowThis(newTreasury);
        FHE.allow(newTreasury, owner);

        emit EscrowRefunded(escrowId, vendor, euint64.unwrap(actualRefund));
    }

    // -------------------------------------------------------------------------
    // Handle View Getters (Returns ciphertext handles — decryptable ONLY via FHE ACL!)
    // -------------------------------------------------------------------------

    /// @notice Returns the encrypted uncommitted treasury balance handle.
    function getTreasuryBalance() external view returns (euint64) {
        return _treasuryBalance;
    }

    /// @notice Returns the encrypted budget cap handle for `currentPeriod`.
    function getBudgetCap() external view returns (euint64) {
        return _budgetCap;
    }

    /// @notice Returns the encrypted aggregate escrow balance locked in the vault.
    function getEscrowTotalLocked() external view returns (euint64) {
        return _escrowTotalLocked;
    }

    /// @notice Returns the encrypted aggregate payroll spend handle for `periodId`.
    function getPeriodSpent(uint256 periodId) external view returns (euint64) {
        return _periodSpent[periodId];
    }

    /// @notice Returns non-monetary metadata for a payroll run.
    function getPayrollRun(uint256 runId) external view returns (PayrollRun memory) {
        return _payrollRuns[runId];
    }

    /// @notice Returns the encrypted payslip handle for `(runId, recipient)`.
    function getPayslip(uint256 runId, address recipient) external view returns (euint64) {
        return _runPayslips[runId][recipient];
    }

    /// @notice Returns the encrypted latest payslip handle for `recipient`.
    function getEmployeeLastPay(address recipient) external view returns (euint64) {
        return _employeeLastPay[recipient];
    }

    /// @notice Returns the encrypted cumulative payout handle for `recipient`.
    function getEmployeeTotalPaid(address recipient) external view returns (euint64) {
        return _employeeTotalPaid[recipient];
    }

    /// @notice Returns vendor escrow struct (amount field is an encrypted `euint64` handle).
    function getEscrow(uint256 escrowId) external view returns (Escrow memory) {
        return _escrows[escrowId];
    }
}
