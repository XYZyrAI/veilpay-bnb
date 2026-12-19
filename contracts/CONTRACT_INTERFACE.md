# VeilPayVault — Contract Interface & Confidentiality Specification

**Compiled with:** `solc 0.8.27` · `evm_version = "cancun"` · `optimizer = true (800 runs)` · `via_ir = false`
**Dependencies (`soldeer.lock`):** `@fhevm/solidity 0.14.9` · `@fhevm/forge 0.14.1` · `@encrypted-types 0.0.4` · `forge-std 1.11.0`
**Config base:** `ZamaMultiChainConfig` (auto-routes chain IDs `97`, `56`, `11155111`, `1`, `80002`, `137`, `31337`)
**ABI JSON:** `contracts/abi/VeilPayVault.abi.json` (70 entries, UTF-8 no BOM)

---

## 1. Bytecode Sizes & Constants

| Contract | Runtime Size | EIP-170 Limit Margin | Initcode Size | EIP-3860 Limit Margin |
|---|---:|---:|---:|---:|
| **`VeilPayVault`** | `12,381 B` | `12,195 B` | `13,850 B` | `35,302 B` |
| `MockConfidentialUSDC` *(test only)* | `5,152 B` | `19,424 B` | — | — |

- `MAX_BATCH_SIZE = 7` (sized against Zama FHEVM's production HCU limits: `maxHCUDepthPerTx = 5,000,000`, `maxHCUPerTx = 20,000,000`).
- **Measured `executePayrollBatch` cost at `n = 7` (production HCU caps enabled):**
  - `batchMax_txHCU`: **`7,167,480`** (`35.8%` of `20,000,000` tx cap)
  - `batchMax_depthHCU`: **`4,588,032`** (`91.8%` of `5,000,000` depth cap)
- Why `7` instead of `10`: initial unoptimized loop hit `HCUTransactionDepthLimitExceeded` at `n = 10` (`6,298,032` depth HCU). Refactoring headroom to a single algebraic invariant (`available = min(treasury, max(0, cap - spent))`) eliminated overflow branches inside the loop and guaranteed safe execution within production caps.

---

## 2. Constructor & Verified BSC Testnet (Chain ID `97`) Addresses

```solidity
constructor(address token_, address initialOwner_)
```

| Parameter / Protocol Contract | Address (BSC Testnet, Chain ID `97`) | Notes |
|---|---|---|
| **`VeilPayVault` (LIVE)** | `0x2511Bc07c7A6BC582E0afDd54029BCa8e945007C` | Deployed block `149399995` (tx `0x3c0cb92bd05d7c1e7106751a216c34c1aada0cc2cde26328ae91c0e4c6e8bef5`), **Sourcify `exact_match`** (`matchId: 62633567`) |
| `token_` (`cUSDCMock` EIP-1967 Proxy) | `0xbD875FBC6048461f703691793049Da082CeF9e78` | Verified live (`decimals() = 6`, `rate() = 1`, `confidentialProtocolId() = 10001`) |
| `cUSDCMock` Implementation | `0xc2200ccdb8900a7678f0223528536332c2496795` | Sourcify `exact_match` ABI verified |
| `USDCMock` (underlying ERC-20) | `0xF468c93b4F9c5Fc72698d0674B7C5c61ceD124DC` | Wrap via `cUSDCMock.wrap(to, amount)` |
| Zama `ACL` | `0x9Adac873Ae2f737AF011f0778305Cff0B220ac36` | Auto-configured via `ZamaMultiChainConfig` |
| Zama `FHEVMExecutor` | `0x24f6bBCd97E2FE90E43cb9C32B89A9828d8Ece08` | Auto-configured via `ZamaMultiChainConfig` |
| Zama `KMSVerifier` | `0x1F7CAD0c05fDED5F988683AdfDB4F242b310cdcB` | Auto-configured via `ZamaMultiChainConfig` |
| `initialOwner_` | Deployer wallet (or multisig via `INITIAL_OWNER` env) | Supports two-step ownership handoff |

> **Deployment prerequisite:** Caller must first approve `VeilPayVault` on `cUSDCMock` via `setOperator(vaultAddress, until)` before calling `fundTreasury`.

---

## 3. Role & ACL Decryption Matrix ("What Stays Encrypted & Who Can Decrypt It")

All encrypted quantities are stored as `euint64` ciphertext handles (`bytes32` in ABI). **No plaintext amounts appear in storage, calldata, return values, or events.**

| State / Handle | Public on BscScan? | `owner` (Treasurer) | `recipient` / `vendor` | `auditor` | Shared `verifier` (e.g., Lender) | Stranger / Public |
|---|---|---|---|---|---|---|
| `_treasuryBalance` (`getTreasuryBalance()`) | Handle only (`bytes32`) | Always (current handle) | Never | Only via `grantAuditorTreasuryAccess()` | Never | Never |
| `_budgetCap` (`getBudgetCap()`) | Handle only | Always | Never | Only via `grantAuditorTreasuryAccess()` | Never | Never |
| `_periodSpent[periodId]` (`getPeriodSpent(id)`) | Handle only | Always | Never | If `autoShareAggregate == true` OR `grantAuditorPeriodAccess(id)` | Never | Never |
| `_runPayslips[runId][recipient]` (`getPayslip(runId, addr)`) | Handle only | Always (payroll reconciliation) | Own handle only | Never by default *(only `grantAuditorRecipientAccess`)* | Only if recipient calls `sharePayslipWith(runId, verifier)` | Never |
| `_employeeLastPay[recipient]` | Handle only | Always | Own handle only | Never | Never | Never |
| `_employeeTotalPaid[recipient]` | Handle only | Always | Own handle only | Never | Only if recipient calls `shareTotalPaidWith(verifier)` | Never |
| `_escrows[id].amount` (`getEscrow(id)`) | Handle only | Always | Assigned `vendor` only | Never | Never | Never |
| `_escrowTotalLocked` (`getEscrowTotalLocked()`) | Handle only | Always | Never | Never | Never | Never |
| Metadata (`owner`, `auditor`, `currentPeriod`, `runId`, `escrowId`, timestamps, addresses, `headcount`, `memoRoot`, `milestoneHash`, `deadline`, `status`) | **Public** | Yes | Yes | Yes | Yes | Yes |

### Cryptographic Caveats (Honest Disclosure)
- **ACL revocation on Zama FHEVM:** Grants on already-created ciphertext handles are permanent on-chain. Calling `revokeAuditor()` clears the auditor and disables `autoShareAggregate`, preventing decryption of any **future** period or treasury handles created after revocation.
- **Branchless anti-leakage:** Over-budget payroll items and underfunded escrows NEVER revert on insufficient funds or exceeded cap. `FHE.select(le(requested, available), requested, 0)` zeroes the payout silently so observers cannot binary-search the treasury balance or budget cap via revert side channels.
- **ERC-7984 return-value safety:** `fundTreasury`, `executePayrollBatch`, and `releaseEscrow` ALWAYS account using the `euint64 transferred` handle returned by `cUSDCMock` (never blindly trusting the requested amount).

---

## 4. Complete Function Reference

*(In ABI JSON, `euint64` and `externalEuint64` both encode as `bytes32`.)*

### Governance & Selective Disclosure
| Signature | Access | Purpose |
|---|---|---|
| `transferOwnership(address newOwner)` | `onlyOwner` | Starts two-step ownership transfer |
| `acceptOwnership()` | `pendingOwner` | Completes transfer & re-grants current aggregate handles |
| `setAuditor(address newAuditor, bool autoShareAggregate_)` | `onlyOwner` | Sets compliance auditor; optional auto-share for aggregate `_periodSpent` only |
| `revokeAuditor()` | `onlyOwner` | Clears auditor & stops future ACL grants |
| `grantAuditorPeriodAccess(uint256 periodId)` | `onlyOwner` | Grants auditor decryption of aggregate `_periodSpent[periodId]` only |
| `grantAuditorTreasuryAccess()` | `onlyOwner` | Grants auditor decryption of `_treasuryBalance` and `_budgetCap` |
| `grantAuditorRecipientAccess(uint256 runId, address recipient)` | `onlyOwner` | Explicit single-payslip tax audit disclosure |
| `sharePayslipWith(uint256 runId, address verifier)` | Recipient | Employee shares one run's payslip handle with lender/landlord |
| `shareTotalPaidWith(address verifier)` | Recipient | Employee shares cumulative earned total with verifier |

### Treasury, Budget Cap & Payroll
| Signature | Access | Purpose |
|---|---|---|
| `fundTreasury(externalEuint64 encryptedAmount, bytes inputProof) returns (euint64)` | Anyone (requires ERC-7984 `setOperator`) | Pulls `cUSDCMock` via `confidentialTransferFrom` and credits actual `transferred` |
| `setBudgetCap(externalEuint64 encryptedCap, bytes inputProof)` | `onlyOwner` | Sets/updates active period encrypted budget cap |
| `advancePeriod(externalEuint64 newEncryptedCap, bytes inputProof) returns (uint256)` | `onlyOwner` | Increments `currentPeriod`, sets new cap, zeroes `_periodSpent` |
| `executePayrollBatch(address[] recipients, externalEuint64[] encryptedAmounts, bytes[] inputProofs, bytes32[] memoHashes) returns (uint256 runId)` | `onlyOwner` | Max 7 recipients; duplicate/zero checks; branchless cap/balance check; pushes `cUSDCMock` |

### Confidential Vendor Milestone Escrow
| Signature | Access | Purpose |
|---|---|---|
| `createEscrow(address vendor, externalEuint64 encryptedAmount, bytes inputProof, uint64 deadline, bytes32 milestoneHash) returns (uint256 escrowId)` | `onlyOwner` | Locks encrypted funds from uncommitted treasury (`0` branchlessly if insufficient) |
| `releaseEscrow(uint256 escrowId) returns (euint64)` | `onlyOwner` | Transfers locked `cUSDCMock` to `vendor` |
| `refundEscrow(uint256 escrowId)` | `onlyOwner` | Returns expired (`block.timestamp >= deadline`) escrow back to treasury |

### View Getters (handles & public metadata)
- `token()`, `owner()`, `pendingOwner()`, `auditor()`, `autoShareAggregate()`, `currentPeriod()`, `nextRunId()`, `nextEscrowId()`, `hasBudgetCap()`, `MAX_BATCH_SIZE()`, `confidentialProtocolId()`
- `getTreasuryBalance() -> euint64`
- `getBudgetCap() -> euint64`
- `getEscrowTotalLocked() -> euint64`
- `getPeriodSpent(uint256 periodId) -> euint64`
- `getPayrollRun(uint256 runId) -> PayrollRun`
- `getPayslip(uint256 runId, address recipient) -> euint64`
- `getEmployeeLastPay(address recipient) -> euint64`
- `getEmployeeTotalPaid(address recipient) -> euint64`
- `getEscrow(uint256 escrowId) -> Escrow`

---

## 5. Events (Handles & Hashes Only — Zero Plaintext Amounts)

- `OwnershipTransferStarted(address indexed currentOwner, address indexed pendingOwner)`
- `OwnershipTransferred(address indexed previousOwner, address indexed newOwner)`
- `AuditorUpdated(address indexed previousAuditor, address indexed newAuditor, bool autoShareAggregate)`
- `AuditorPeriodAccessGranted(address indexed auditor, uint256 indexed periodId, bytes32 totalHandle)`
- `AuditorTreasuryAccessGranted(address indexed auditor, bytes32 treasuryHandle, bytes32 budgetCapHandle)`
- `AuditorRecipientAccessGranted(address indexed auditor, uint256 indexed runId, address indexed recipient, bytes32 payslipHandle)`
- `PayslipShared(address indexed recipient, uint256 indexed runId, address indexed verifier, bytes32 payslipHandle)`
- `TotalPaidShared(address indexed recipient, address indexed verifier, bytes32 totalHandle)`
- `TreasuryFunded(address indexed funder, bytes32 transferredHandle, bytes32 newBalanceHandle)`
- `BudgetCapUpdated(uint256 indexed periodId, bytes32 budgetCapHandle)`
- `PeriodAdvanced(uint256 indexed newPeriodId, bytes32 budgetCapHandle)`
- `PayrollBatchExecuted(uint256 indexed runId, uint256 indexed periodId, uint16 headcount, bytes32 memoRoot, bytes32 periodSpentHandle)`
- `PayslipIssued(uint256 indexed runId, uint256 indexed periodId, address indexed recipient, bytes32 amountHandle, bytes32 memoHash)`
- `EscrowCreated(uint256 indexed escrowId, address indexed vendor, uint64 deadline, bytes32 milestoneHash, bytes32 amountHandle)`
- `EscrowReleased(uint256 indexed escrowId, address indexed vendor, bytes32 transferredHandle)`
- `EscrowRefunded(uint256 indexed escrowId, address indexed vendor, bytes32 refundedHandle)`

---

## 6. Custom Errors

`Unauthorized()`, `ZeroAddress()`, `InvalidRecipient(address)`, `DuplicateRecipient(address)`, `EmptyBatch()`, `BatchTooLarge(uint256 length, uint256 maxAllowed)`, `LengthMismatch()`, `InvalidDeadline(uint64 deadline, uint256 currentTimestamp)`, `EscrowNotActive(uint256 escrowId, EscrowStatus status)`, `EscrowNotExpired(uint256 escrowId, uint64 deadline, uint256 currentTimestamp)`, `PayslipNotFound(uint256 runId, address recipient)`, `ValueNotInitialized()`, `AuditorNotSet()`, `ReentrancyDetected()`, `OperatorNotApproved(address holder, address operator)`.

---

## 7. Verified Test Results (`forge test -vv`)

```text
Ran 17 tests for test/VeilPayVault.t.sol:VeilPayVaultTest
[PASS] test_ACL_EmployeeCannotDecryptPeerPayslipOrAggregate() (gas: 2500123)
[PASS] test_AccessControl_RejectsUnauthorizedCallers() (gas: 7447)
[PASS] test_AuditorRevocationStopsFuturePeriodHandleAccess() (gas: 3302309)
[PASS] test_BudgetCapLoweredMidPeriodClampsRemainingHeadroomToZero() (gas: 2986599)
[PASS] test_Escrow_BranchlessZeroLockWhenTreasuryInsufficient() (gas: 866477)
[PASS] test_Escrow_CreateVerifyRelease() (gas: 1393117)
[PASS] test_Escrow_ExpiredRefundRestoresTreasury() (gas: 1201056)
[PASS] test_ExecutePayrollBatch_AllWithinCap() (gas: 3238783)
[PASS] test_ExecutePayrollBatch_BranchlessBudgetCapEnforcement() (gas: 3158461)
[PASS] test_ExecutePayrollBatch_BranchlessInsufficientTreasuryAndOverflowGuard() (gas: 3158421)
[PASS] test_ExecutePayrollBatch_ValidationReverts() (gas: 81522)
[PASS] test_FundTreasury_RevertsWithoutOperatorApproval() (gas: 235233)
[PASS] test_FundTreasury_TransfersRealERC7984AndUpdatesEncryptedBalance() (gas: 414373)
[PASS] test_FundTreasury_UsesActualTransferredOnInsufficientSenderBalance() (gas: 414441)
[PASS] test_MaxBatchSizeExecutesCleanlyWithinRealHCULimits() (gas: 6129101)
[PASS] test_SelectiveDisclosure_AuditorSeesAggregateOnlyAndLenderSeesSharedRun() (gas: 3987849)
[PASS] test_TwoStepOwnershipTransfer() (gas: 617229)
Suite result: ok. 17 passed; 0 failed; 0 skipped; finished in 313.73ms (2.08s CPU time)
```

---

## 8. Deploy Command (BSC Testnet, Chain ID `97`)

```powershell
cd contracts
forge soldeer install
forge test -vv
$env:PRIVATE_KEY = "<deployer_private_key>"
forge script script/DeployVeilPay.s.sol:DeployVeilPay --rpc-url https://bsc-testnet-rpc.publicnode.com --broadcast
```
*(Script never hardcodes keys; defaults `CUSDC_ADDRESS` to `0xbD875FBC6048461f703691793049Da082CeF9e78` and prints the exact `forge verify-contract` command for BscScan Testnet.)*
