// SPDX-License-Identifier: MIT
pragma solidity ^0.8.27;

import {TestFhevm} from "@fhevm/forge/TestFhevm.sol";
import {FhevmHCUMeter} from "@fhevm/forge/IFhevm.sol";
import {IACL} from "@fhevm/forge/interfaces/IACL.sol";
import {ICleartextHCULimit} from "@fhevm/forge/_host/_internal/interfaces/ICleartextHCULimit.sol";
import {HCU_LIMIT_ADDRESS} from "@fhevm/forge/_host/_internal/LocalHostAddresses.sol";
import {euint64, externalEuint64} from "@fhevm/solidity/lib/FHE.sol";
import {VeilPayVault} from "../src/VeilPayVault.sol";
import {MockConfidentialUSDC} from "../src/mocks/MockConfidentialUSDC.sol";

contract VeilPayVaultTest is TestFhevm {
    MockConfidentialUSDC internal usdc;
    VeilPayVault internal vault;

    address internal owner;
    uint256 internal ownerPk;

    address internal alice;
    uint256 internal alicePk;

    address internal bob;
    uint256 internal bobPk;

    address internal carol;
    uint256 internal carolPk;

    address internal auditor;
    uint256 internal auditorPk;

    address internal vendor;
    uint256 internal vendorPk;

    address internal lender;
    uint256 internal lenderPk;

    address internal stranger;
    uint256 internal strangerPk;

    uint64 internal constant ONE_USDC = 1_000_000;

    function setUp() public override {
        super.setUp();

        (owner, ownerPk) = makeAddrAndKey("owner");
        (alice, alicePk) = makeAddrAndKey("alice");
        (bob, bobPk) = makeAddrAndKey("bob");
        (carol, carolPk) = makeAddrAndKey("carol");
        (auditor, auditorPk) = makeAddrAndKey("auditor");
        (vendor, vendorPk) = makeAddrAndKey("vendor");
        (lender, lenderPk) = makeAddrAndKey("lender");
        (stranger, strangerPk) = makeAddrAndKey("stranger");

        usdc = new MockConfidentialUSDC("Confidential USDC (Mock)", "cUSDCMock", 6);
        vault = new VeilPayVault(address(usdc), owner);

        // Mint 100,000 cUSDCMock to treasury owner and approve vault as ERC-7984 operator.
        usdc.mint(owner, 100_000 * ONE_USDC);
        vm.prank(owner);
        usdc.setOperator(address(vault), uint48(block.timestamp + 365 days));
    }

    // -------------------------------------------------------------------------
    // Helpers
    // -------------------------------------------------------------------------

    function _fund(address funder, uint64 amount) internal {
        (externalEuint64 enc, bytes memory proof) = encryptUint64(amount, address(vault), funder);
        vm.prank(funder);
        vault.fundTreasury(enc, proof);
    }

    function _setBudgetCap(uint64 cap) internal {
        (externalEuint64 enc, bytes memory proof) = encryptUint64(cap, address(vault), owner);
        vm.prank(owner);
        vault.setBudgetCap(enc, proof);
    }

    function _encryptBatch(address[] memory recipients, uint64[] memory amounts)
        internal
        returns (externalEuint64[] memory encs, bytes[] memory proofs, bytes32[] memory memos)
    {
        uint256 len = recipients.length;
        encs = new externalEuint64[](len);
        proofs = new bytes[](len);
        memos = new bytes32[](len);
        for (uint256 i = 0; i < len; ++i) {
            (encs[i], proofs[i]) = encryptUint64(amounts[i], address(vault), owner);
            memos[i] = keccak256(abi.encodePacked("payroll-memo-", i, recipients[i]));
        }
    }

    /// @notice External wrapper so `try/catch` catches unauthorized `decrypt` reverts cleanly.
    ///         (Raw `vm.expectRevert()` cannot wrap `decrypt()` directly because `StdFhevmDecrypt`
    ///          calls the local `FhevmVm.enterUnmetered()` cheatcode before verifying ACL.)
    function decryptExternal(euint64 handle, address target, uint256 pk) external returns (uint64) {
        return decrypt(handle, target, pk);
    }

    function _assertDecryptDenied(euint64 handle, address target, uint256 pk, address unauthorized) internal {
        IACL acl = IACL(getFhevmCoprocessorConfigOf(target).acl);
        assertFalse(acl.persistAllowed(euint64.unwrap(handle), unauthorized), "ACL must deny unauthorized address");
        bool reverted;
        try this.decryptExternal(handle, target, pk) {
            reverted = false;
        } catch {
            reverted = true;
        }
        assertTrue(reverted, "userDecrypt must revert for unauthorized address");
    }

    // -------------------------------------------------------------------------
    // 1. Treasury Funding & ERC-7984 Custody
    // -------------------------------------------------------------------------

    function test_FundTreasury_TransfersRealERC7984AndUpdatesEncryptedBalance() public {
        _fund(owner, 50_000 * ONE_USDC);

        uint64 treasuryBal = decrypt(vault.getTreasuryBalance(), address(vault), ownerPk);
        uint64 ownerTokenBal = decrypt(usdc.confidentialBalanceOf(owner), address(usdc), ownerPk);

        assertEq(treasuryBal, 50_000 * ONE_USDC, "vault treasury handle mismatch");
        assertEq(ownerTokenBal, 50_000 * ONE_USDC, "owner cUSDC balance should decrease");
        assertTrue(euint64.unwrap(usdc.confidentialBalanceOf(address(vault))) != bytes32(0), "vault holds cUSDC handle");
    }

    function test_FundTreasury_RevertsWithoutOperatorApproval() public {
        usdc.mint(stranger, 1_000 * ONE_USDC);
        (externalEuint64 enc, bytes memory proof) = encryptUint64(1_000 * ONE_USDC, address(vault), stranger);

        vm.prank(stranger);
        vm.expectRevert(abi.encodeWithSelector(VeilPayVault.OperatorNotApproved.selector, stranger, address(vault)));
        vault.fundTreasury(enc, proof);
    }

    function test_FundTreasury_UsesActualTransferredOnInsufficientSenderBalance() public {
        // Owner only holds 100,000 cUSDCMock; try funding 150,000 -> ERC-7984 transfers 0 branchlessly.
        _fund(owner, 150_000 * ONE_USDC);

        uint64 treasuryBal = decrypt(vault.getTreasuryBalance(), address(vault), ownerPk);
        uint64 ownerTokenBal = decrypt(usdc.confidentialBalanceOf(owner), address(usdc), ownerPk);

        assertEq(treasuryBal, 0, "treasury must credit actual transferred (0), never requested");
        assertEq(ownerTokenBal, 100_000 * ONE_USDC, "owner token balance must remain untouched");
    }

    // -------------------------------------------------------------------------
    // 2. Branchless Confidential Batch Payroll
    // -------------------------------------------------------------------------

    function test_ExecutePayrollBatch_AllWithinCap() public {
        _fund(owner, 30_000 * ONE_USDC);
        _setBudgetCap(20_000 * ONE_USDC);

        vm.prank(owner);
        vault.setAuditor(auditor, true);

        address[] memory recipients = new address[](3);
        recipients[0] = alice;
        recipients[1] = bob;
        recipients[2] = carol;

        uint64[] memory amounts = new uint64[](3);
        amounts[0] = 6_000 * ONE_USDC;
        amounts[1] = 4_500 * ONE_USDC;
        amounts[2] = 3_500 * ONE_USDC;

        (externalEuint64[] memory encs, bytes[] memory proofs, bytes32[] memory memos) =
            _encryptBatch(recipients, amounts);

        vm.prank(owner);
        uint256 runId = vault.executePayrollBatch(recipients, encs, proofs, memos);
        assertEq(runId, 1);

        // Each employee decrypts exact payslip and ERC-7984 balance.
        assertEq(decrypt(vault.getPayslip(runId, alice), address(vault), alicePk), 6_000 * ONE_USDC);
        assertEq(decrypt(vault.getPayslip(runId, bob), address(vault), bobPk), 4_500 * ONE_USDC);
        assertEq(decrypt(vault.getPayslip(runId, carol), address(vault), carolPk), 3_500 * ONE_USDC);

        assertEq(decrypt(usdc.confidentialBalanceOf(alice), address(usdc), alicePk), 6_000 * ONE_USDC);
        assertEq(decrypt(usdc.confidentialBalanceOf(bob), address(usdc), bobPk), 4_500 * ONE_USDC);
        assertEq(decrypt(usdc.confidentialBalanceOf(carol), address(usdc), carolPk), 3_500 * ONE_USDC);

        // Owner decrypts remaining treasury and aggregate period spend.
        assertEq(decrypt(vault.getTreasuryBalance(), address(vault), ownerPk), 16_000 * ONE_USDC);
        assertEq(decrypt(vault.getPeriodSpent(1), address(vault), ownerPk), 14_000 * ONE_USDC);

        // Auditor decrypts aggregate period spend automatically (autoShareAggregate = true).
        assertEq(decrypt(vault.getPeriodSpent(1), address(vault), auditorPk), 14_000 * ONE_USDC);

        // Verify metadata contains no plaintext amounts.
        VeilPayVault.PayrollRun memory meta = vault.getPayrollRun(runId);
        assertEq(meta.periodId, 1);
        assertEq(meta.headcount, 3);
        assertTrue(meta.memoRoot != bytes32(0));
    }

    function test_ExecutePayrollBatch_BranchlessBudgetCapEnforcement() public {
        _fund(owner, 50_000 * ONE_USDC);
        _setBudgetCap(10_000 * ONE_USDC);

        address[] memory recipients = new address[](3);
        recipients[0] = alice; // 6,000 -> fits (spent = 6,000)
        recipients[1] = bob; // 5,000 -> exceeds cap 10,000 -> silently 0!
        recipients[2] = carol; // 4,000 -> fits (spent = 10,000)

        uint64[] memory amounts = new uint64[](3);
        amounts[0] = 6_000 * ONE_USDC;
        amounts[1] = 5_000 * ONE_USDC;
        amounts[2] = 4_000 * ONE_USDC;

        (externalEuint64[] memory encs, bytes[] memory proofs, bytes32[] memory memos) =
            _encryptBatch(recipients, amounts);

        // Must NOT revert (no cap-value side-channel leak).
        vm.prank(owner);
        uint256 runId = vault.executePayrollBatch(recipients, encs, proofs, memos);

        assertEq(decrypt(vault.getPayslip(runId, alice), address(vault), alicePk), 6_000 * ONE_USDC);
        assertEq(decrypt(vault.getPayslip(runId, bob), address(vault), bobPk), 0);
        assertEq(decrypt(vault.getPayslip(runId, carol), address(vault), carolPk), 4_000 * ONE_USDC);

        assertEq(decrypt(usdc.confidentialBalanceOf(bob), address(usdc), bobPk), 0);
        assertEq(decrypt(vault.getPeriodSpent(1), address(vault), ownerPk), 10_000 * ONE_USDC);
        assertEq(decrypt(vault.getTreasuryBalance(), address(vault), ownerPk), 40_000 * ONE_USDC);
    }

    function test_ExecutePayrollBatch_BranchlessInsufficientTreasuryAndOverflowGuard() public {
        _fund(owner, 5_000 * ONE_USDC);
        _setBudgetCap(type(uint64).max);

        address[] memory recipients = new address[](3);
        recipients[0] = alice; // 4,000 -> succeeds (rem = 1,000)
        recipients[1] = bob; // uint64 max -> must NOT overflow wraparound, zeroes out!
        recipients[2] = carol; // 1,000 -> succeeds (rem = 0)

        uint64[] memory amounts = new uint64[](3);
        amounts[0] = 4_000 * ONE_USDC;
        amounts[1] = type(uint64).max;
        amounts[2] = 1_000 * ONE_USDC;

        (externalEuint64[] memory encs, bytes[] memory proofs, bytes32[] memory memos) =
            _encryptBatch(recipients, amounts);

        vm.prank(owner);
        uint256 runId = vault.executePayrollBatch(recipients, encs, proofs, memos);

        assertEq(decrypt(vault.getPayslip(runId, alice), address(vault), alicePk), 4_000 * ONE_USDC);
        assertEq(decrypt(vault.getPayslip(runId, bob), address(vault), bobPk), 0);
        assertEq(decrypt(vault.getPayslip(runId, carol), address(vault), carolPk), 1_000 * ONE_USDC);
        assertEq(decrypt(vault.getTreasuryBalance(), address(vault), ownerPk), 0);
        assertEq(decrypt(vault.getPeriodSpent(1), address(vault), ownerPk), 5_000 * ONE_USDC);
    }

    // -------------------------------------------------------------------------
    // 3. ACL Privacy & Selective Disclosure
    // -------------------------------------------------------------------------

    function test_ACL_EmployeeCannotDecryptPeerPayslipOrAggregate() public {
        _fund(owner, 20_000 * ONE_USDC);
        _setBudgetCap(20_000 * ONE_USDC);

        address[] memory recipients = new address[](2);
        recipients[0] = alice;
        recipients[1] = bob;

        uint64[] memory amounts = new uint64[](2);
        amounts[0] = 7_777 * ONE_USDC;
        amounts[1] = 3_333 * ONE_USDC;

        (externalEuint64[] memory encs, bytes[] memory proofs, bytes32[] memory memos) =
            _encryptBatch(recipients, amounts);

        vm.prank(owner);
        uint256 runId = vault.executePayrollBatch(recipients, encs, proofs, memos);

        euint64 bobPayslip = vault.getPayslip(runId, bob);
        euint64 periodTotal = vault.getPeriodSpent(1);
        euint64 treasury = vault.getTreasuryBalance();

        // Alice CANNOT decrypt Bob's payslip, period total, or treasury balance.
        _assertDecryptDenied(bobPayslip, address(vault), alicePk, alice);
        _assertDecryptDenied(periodTotal, address(vault), alicePk, alice);
        _assertDecryptDenied(treasury, address(vault), alicePk, alice);

        // Stranger CANNOT decrypt period total.
        _assertDecryptDenied(periodTotal, address(vault), strangerPk, stranger);
    }

    function test_SelectiveDisclosure_AuditorSeesAggregateOnlyAndLenderSeesSharedRun() public {
        _fund(owner, 30_000 * ONE_USDC);
        _setBudgetCap(25_000 * ONE_USDC);

        vm.prank(owner);
        vault.setAuditor(auditor, false);

        // Run 1
        address[] memory r1 = new address[](2);
        r1[0] = alice;
        r1[1] = bob;
        uint64[] memory a1 = new uint64[](2);
        a1[0] = 5_000 * ONE_USDC;
        a1[1] = 4_000 * ONE_USDC;
        (externalEuint64[] memory e1, bytes[] memory p1, bytes32[] memory m1) = _encryptBatch(r1, a1);
        vm.prank(owner);
        uint256 run1 = vault.executePayrollBatch(r1, e1, p1, m1);

        // Auditor has NO access yet because autoShareAggregate = false.
        _assertDecryptDenied(vault.getPeriodSpent(1), address(vault), auditorPk, auditor);

        // Treasurer explicitly grants aggregate period access ONLY.
        vm.prank(owner);
        vault.grantAuditorPeriodAccess(1);
        assertEq(decrypt(vault.getPeriodSpent(1), address(vault), auditorPk), 9_000 * ONE_USDC);

        // Auditor STILL cannot decrypt individual payslips or treasury balance.
        _assertDecryptDenied(vault.getPayslip(run1, alice), address(vault), auditorPk, auditor);
        _assertDecryptDenied(vault.getTreasuryBalance(), address(vault), auditorPk, auditor);

        // Run 2 so Alice has two payslips.
        address[] memory r2 = new address[](1);
        r2[0] = alice;
        uint64[] memory a2 = new uint64[](1);
        a2[0] = 5_500 * ONE_USDC;
        (externalEuint64[] memory e2, bytes[] memory p2, bytes32[] memory m2) = _encryptBatch(r2, a2);
        vm.prank(owner);
        uint256 run2 = vault.executePayrollBatch(r2, e2, p2, m2);

        // Alice shares ONLY run1 payslip with her lender.
        vm.prank(alice);
        vault.sharePayslipWith(run1, lender);

        assertEq(decrypt(vault.getPayslip(run1, alice), address(vault), lenderPk), 5_000 * ONE_USDC);

        // Lender CANNOT see Alice's run2 payslip or cumulative total!
        _assertDecryptDenied(vault.getPayslip(run2, alice), address(vault), lenderPk, lender);
        _assertDecryptDenied(vault.getEmployeeTotalPaid(alice), address(vault), lenderPk, lender);

        // Alice shares cumulative total separately.
        vm.prank(alice);
        vault.shareTotalPaidWith(lender);
        assertEq(decrypt(vault.getEmployeeTotalPaid(alice), address(vault), lenderPk), 10_500 * ONE_USDC);
    }

    function test_AuditorRevocationStopsFuturePeriodHandleAccess() public {
        _fund(owner, 30_000 * ONE_USDC);
        vm.prank(owner);
        vault.setAuditor(auditor, true);

        // Period 1
        (externalEuint64 cap1, bytes memory cap1Proof) = encryptUint64(15_000 * ONE_USDC, address(vault), owner);
        vm.prank(owner);
        vault.setBudgetCap(cap1, cap1Proof);

        address[] memory r = new address[](1);
        r[0] = alice;
        uint64[] memory a = new uint64[](1);
        a[0] = 2_000 * ONE_USDC;
        (externalEuint64[] memory encs, bytes[] memory proofs, bytes32[] memory memos) = _encryptBatch(r, a);
        vm.prank(owner);
        vault.executePayrollBatch(r, encs, proofs, memos);
        assertEq(decrypt(vault.getPeriodSpent(1), address(vault), auditorPk), 2_000 * ONE_USDC);

        // Revoke auditor and roll into Period 2.
        vm.prank(owner);
        vault.revokeAuditor();
        assertEq(vault.auditor(), address(0));

        (externalEuint64 cap2, bytes memory cap2Proof) = encryptUint64(10_000 * ONE_USDC, address(vault), owner);
        vm.prank(owner);
        uint256 p2 = vault.advancePeriod(cap2, cap2Proof);
        assertEq(p2, 2);

        (externalEuint64[] memory encs2, bytes[] memory proofs2, bytes32[] memory memos2) = _encryptBatch(r, a);
        vm.prank(owner);
        vault.executePayrollBatch(r, encs2, proofs2, memos2);

        // Former auditor CANNOT decrypt new Period 2 spend handle.
        _assertDecryptDenied(vault.getPeriodSpent(2), address(vault), auditorPk, auditor);
        // Owner CAN decrypt Period 2 spend.
        assertEq(decrypt(vault.getPeriodSpent(2), address(vault), ownerPk), 2_000 * ONE_USDC);
    }

    // -------------------------------------------------------------------------
    // 4. Confidential Vendor Milestone Escrow
    // -------------------------------------------------------------------------

    function test_Escrow_CreateVerifyRelease() public {
        _fund(owner, 25_000 * ONE_USDC);

        uint64 deadline = uint64(block.timestamp + 14 days);
        bytes32 milestoneHash = keccak256("Milestone-1: Smart Contract Audit Delivery");
        (externalEuint64 enc, bytes memory proof) = encryptUint64(8_000 * ONE_USDC, address(vault), owner);

        vm.prank(owner);
        uint256 escrowId = vault.createEscrow(vendor, enc, proof, deadline, milestoneHash);
        assertEq(escrowId, 1);

        VeilPayVault.Escrow memory esc = vault.getEscrow(escrowId);
        assertEq(esc.vendor, vendor);
        assertEq(uint8(esc.status), uint8(VeilPayVault.EscrowStatus.Active));

        // Vendor confirms locked escrow amount before starting work; stranger cannot.
        assertEq(decrypt(esc.amount, address(vault), vendorPk), 8_000 * ONE_USDC);
        _assertDecryptDenied(esc.amount, address(vault), strangerPk, stranger);

        // Uncommitted treasury dropped to 17,000; locked escrow total is 8,000.
        assertEq(decrypt(vault.getTreasuryBalance(), address(vault), ownerPk), 17_000 * ONE_USDC);
        assertEq(decrypt(vault.getEscrowTotalLocked(), address(vault), ownerPk), 8_000 * ONE_USDC);

        // Release escrow to vendor.
        vm.prank(owner);
        vault.releaseEscrow(escrowId);

        assertEq(uint8(vault.getEscrow(escrowId).status), uint8(VeilPayVault.EscrowStatus.Released));
        assertEq(decrypt(usdc.confidentialBalanceOf(vendor), address(usdc), vendorPk), 8_000 * ONE_USDC);
        assertEq(decrypt(vault.getEscrowTotalLocked(), address(vault), ownerPk), 0);

        // Double release must revert.
        vm.prank(owner);
        vm.expectRevert(
            abi.encodeWithSelector(
                VeilPayVault.EscrowNotActive.selector, escrowId, VeilPayVault.EscrowStatus.Released
            )
        );
        vault.releaseEscrow(escrowId);
    }

    function test_Escrow_ExpiredRefundRestoresTreasury() public {
        _fund(owner, 15_000 * ONE_USDC);

        uint64 deadline = uint64(block.timestamp + 7 days);
        (externalEuint64 enc, bytes memory proof) = encryptUint64(6_000 * ONE_USDC, address(vault), owner);

        vm.prank(owner);
        uint256 escrowId = vault.createEscrow(vendor, enc, proof, deadline, keccak256("Milestone-2"));

        // Early refund reverts.
        vm.prank(owner);
        vm.expectRevert(
            abi.encodeWithSelector(VeilPayVault.EscrowNotExpired.selector, escrowId, deadline, block.timestamp)
        );
        vault.refundEscrow(escrowId);

        // Fast-forward past deadline and refund.
        vm.warp(deadline);
        vm.prank(owner);
        vault.refundEscrow(escrowId);

        assertEq(uint8(vault.getEscrow(escrowId).status), uint8(VeilPayVault.EscrowStatus.Refunded));
        assertEq(decrypt(vault.getTreasuryBalance(), address(vault), ownerPk), 15_000 * ONE_USDC);
        assertEq(decrypt(vault.getEscrowTotalLocked(), address(vault), ownerPk), 0);
        assertEq(euint64.unwrap(usdc.confidentialBalanceOf(vendor)), bytes32(0), "vendor never received tokens");
    }

    function test_Escrow_BranchlessZeroLockWhenTreasuryInsufficient() public {
        _fund(owner, 2_000 * ONE_USDC);
        uint64 deadline = uint64(block.timestamp + 7 days);
        (externalEuint64 enc, bytes memory proof) = encryptUint64(9_000 * ONE_USDC, address(vault), owner);

        vm.prank(owner);
        uint256 escrowId = vault.createEscrow(vendor, enc, proof, deadline, keccak256("Too-Large"));

        // Silently locks 0 without leaking treasury balance.
        assertEq(decrypt(vault.getEscrow(escrowId).amount, address(vault), vendorPk), 0);
        assertEq(decrypt(vault.getTreasuryBalance(), address(vault), ownerPk), 2_000 * ONE_USDC);
    }

    // -------------------------------------------------------------------------
    // 5. Access Control, Ownership & Edge Cases
    // -------------------------------------------------------------------------

    function test_AccessControl_RejectsUnauthorizedCallers() public {
        (externalEuint64 cap, bytes memory proof) = encryptUint64(5_000 * ONE_USDC, address(vault), stranger);
        vm.prank(stranger);
        vm.expectRevert(VeilPayVault.Unauthorized.selector);
        vault.setBudgetCap(cap, proof);

        vm.prank(stranger);
        vm.expectRevert(VeilPayVault.Unauthorized.selector);
        vault.setAuditor(auditor, true);

        vm.prank(stranger);
        vm.expectRevert(VeilPayVault.Unauthorized.selector);
        vault.revokeAuditor();
    }

    function test_TwoStepOwnershipTransfer() public {
        _fund(owner, 12_000 * ONE_USDC);

        vm.prank(owner);
        vault.transferOwnership(carol);
        assertEq(vault.pendingOwner(), carol);

        vm.prank(stranger);
        vm.expectRevert(VeilPayVault.Unauthorized.selector);
        vault.acceptOwnership();

        vm.prank(carol);
        vault.acceptOwnership();
        assertEq(vault.owner(), carol);
        assertEq(vault.pendingOwner(), address(0));

        // New owner automatically receives ACL on current treasury balance handle.
        assertEq(decrypt(vault.getTreasuryBalance(), address(vault), carolPk), 12_000 * ONE_USDC);
    }

    function test_ExecutePayrollBatch_ValidationReverts() public {
        address[] memory emptyR = new address[](0);
        externalEuint64[] memory emptyE = new externalEuint64[](0);
        bytes[] memory emptyP = new bytes[](0);
        bytes32[] memory emptyM = new bytes32[](0);

        vm.prank(owner);
        vm.expectRevert(VeilPayVault.EmptyBatch.selector);
        vault.executePayrollBatch(emptyR, emptyE, emptyP, emptyM);

        // Length mismatch
        address[] memory oneR = new address[](1);
        oneR[0] = alice;
        vm.prank(owner);
        vm.expectRevert(VeilPayVault.LengthMismatch.selector);
        vault.executePayrollBatch(oneR, emptyE, emptyP, emptyM);

        // Duplicate recipient
        address[] memory dupR = new address[](2);
        dupR[0] = alice;
        dupR[1] = alice;
        uint64[] memory dupA = new uint64[](2);
        dupA[0] = ONE_USDC;
        dupA[1] = ONE_USDC;
        (externalEuint64[] memory encD, bytes[] memory proofD, bytes32[] memory memoD) = _encryptBatch(dupR, dupA);
        vm.prank(owner);
        vm.expectRevert(abi.encodeWithSelector(VeilPayVault.DuplicateRecipient.selector, alice));
        vault.executePayrollBatch(dupR, encD, proofD, memoD);

        // Batch too large (MAX_BATCH_SIZE + 1)
        uint256 maxBatch = vault.MAX_BATCH_SIZE();
        uint256 tooMany = maxBatch + 1;
        address[] memory bigR = new address[](tooMany);
        externalEuint64[] memory bigE = new externalEuint64[](tooMany);
        bytes[] memory bigP = new bytes[](tooMany);
        bytes32[] memory bigM = new bytes32[](tooMany);
        for (uint256 i = 0; i < tooMany; ++i) {
            bigR[i] = address(uint160(0x1000 + i));
        }
        vm.prank(owner);
        vm.expectRevert(abi.encodeWithSelector(VeilPayVault.BatchTooLarge.selector, tooMany, maxBatch));
        vault.executePayrollBatch(bigR, bigE, bigP, bigM);

        // Zero address recipient
        address[] memory zeroR = new address[](1);
        zeroR[0] = address(0);
        uint64[] memory oneA = new uint64[](1);
        oneA[0] = ONE_USDC;
        (externalEuint64[] memory encZ, bytes[] memory proofZ, bytes32[] memory memoZ) = _encryptBatch(zeroR, oneA);
        vm.prank(owner);
        vm.expectRevert(abi.encodeWithSelector(VeilPayVault.InvalidRecipient.selector, address(0)));
        vault.executePayrollBatch(zeroR, encZ, proofZ, memoZ);
    }

    function test_BudgetCapLoweredMidPeriodClampsRemainingHeadroomToZero() public {
        _fund(owner, 30_000 * ONE_USDC);
        _setBudgetCap(10_000 * ONE_USDC);

        address[] memory r1 = new address[](1);
        r1[0] = alice;
        uint64[] memory a1 = new uint64[](1);
        a1[0] = 8_000 * ONE_USDC;
        (externalEuint64[] memory e1, bytes[] memory p1, bytes32[] memory m1) = _encryptBatch(r1, a1);
        vm.prank(owner);
        vault.executePayrollBatch(r1, e1, p1, m1);

        // Lower budget cap below already-spent amount (5,000 < 8,000).
        _setBudgetCap(5_000 * ONE_USDC);

        address[] memory r2 = new address[](1);
        r2[0] = bob;
        uint64[] memory a2 = new uint64[](1);
        a2[0] = 1_000 * ONE_USDC;
        (externalEuint64[] memory e2, bytes[] memory p2, bytes32[] memory m2) = _encryptBatch(r2, a2);
        vm.prank(owner);
        uint256 run2 = vault.executePayrollBatch(r2, e2, p2, m2);

        assertEq(decrypt(vault.getPayslip(run2, bob), address(vault), bobPk), 0);
        assertEq(decrypt(vault.getPeriodSpent(1), address(vault), ownerPk), 8_000 * ONE_USDC);
        assertEq(decrypt(vault.getTreasuryBalance(), address(vault), ownerPk), 22_000 * ONE_USDC);
    }

    function test_MaxBatchSizeExecutesCleanlyWithinRealHCULimits() public {
        _fund(owner, 50_000 * ONE_USDC);
        _setBudgetCap(50_000 * ONE_USDC);

        ICleartextHCULimit lim = ICleartextHCULimit(HCU_LIMIT_ADDRESS);
        uint256 maxDepth = lim.getMaxHCUDepthPerTx();
        uint256 maxTx = lim.getMaxHCUPerTx();

        uint256 n = vault.MAX_BATCH_SIZE();
        address[] memory recipients = new address[](n);
        uint64[] memory amounts = new uint64[](n);
        for (uint256 i = 0; i < n; ++i) {
            recipients[i] = address(uint160(0xBEEF00 + i));
            amounts[i] = 1_000 * ONE_USDC;
        }
        (externalEuint64[] memory encs, bytes[] memory proofs, bytes32[] memory memos) =
            _encryptBatch(recipients, amounts);

        // Full production HCU limits ENFORCED (no disableHCUDepthLimit cheat!).
        resetHCU();
        vm.prank(owner);
        uint256 runId = vault.executePayrollBatch(recipients, encs, proofs, memos);
        FhevmHCUMeter memory meter = lastHCU();

        emit log_named_uint("maxHCUDepthPerTx", maxDepth);
        emit log_named_uint("maxHCUPerTx", maxTx);
        emit log_named_uint("batchMax_txHCU", meter.transaction);
        emit log_named_uint("batchMax_depthHCU", meter.maxHandle);

        assertEq(runId, 1);
        assertLt(meter.maxHandle, maxDepth, "must stay within production HCU depth limit");
        assertLt(meter.transaction, maxTx, "must stay within production HCU tx limit");
        assertEq(decrypt(vault.getPeriodSpent(1), address(vault), ownerPk), uint64(n) * 1_000 * ONE_USDC);
        assertEq(decrypt(vault.getTreasuryBalance(), address(vault), ownerPk), 50_000 * ONE_USDC - uint64(n) * 1_000 * ONE_USDC);
    }
}
