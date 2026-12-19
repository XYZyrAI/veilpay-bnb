import { useState } from 'react';
import {
  FileKey2,
  Eye,
  Share2,
  Briefcase,
  CheckCircle2,
  Undo2,
  Plus,
  Lock,
  AlertTriangle,
} from 'lucide-react';
import type { PreviewEscrowItem, PreviewPayrollRun, TransportMode } from '../types/veilpay';
import { BSC_TESTNET_CHAIN_ID, IS_LIVE_VAULT, VEILPAY_VAULT_ADDRESS, ZAMA_BSC_TESTNET_ADDRESSES } from '../config/contracts';
import { VEILPAY_VAULT_ABI } from '../config/veilpayVaultAbi';
import {
  formatNumberUsdc,
  isValidEvmAddress,
  makeMemoHash,
  makePreviewHandle,
  parseUsdcToBigInt,
  shortAddress,
  shortHandle,
} from '../lib/format';
import { buildPublicClient, buildWalletClient } from '../lib/chainClient';
import { decryptAuthorizedHandle, encryptUint64ForContract } from '../lib/zamaClient';

interface PayslipsEscrowTabProps {
  transportMode: TransportMode;
  walletAddress: `0x${string}` | null;
  walletChainId: number | null;
  runs: PreviewPayrollRun[];
  onSharePayslip: (runId: number, itemIndex: number, verifier: string) => void;
  escrows: PreviewEscrowItem[];
  onCreateEscrow: (item: PreviewEscrowItem) => void;
  onUpdateEscrowStatus: (id: number, status: 'Released' | 'Refunded') => void;
}

export function PayslipsEscrowTab({
  transportMode,
  walletAddress,
  walletChainId,
  runs,
  onSharePayslip,
  escrows,
  onCreateEscrow,
  onUpdateEscrowStatus,
}: PayslipsEscrowTabProps) {
  const [decryptedMap, setDecryptedMap] = useState<Record<string, string>>({});
  const [shareInputs, setShareInputs] = useState<Record<string, string>>({});
  const [customHandle, setCustomHandle] = useState('');
  const [customContract, setCustomContract] = useState<string>(ZAMA_BSC_TESTNET_ADDRESSES.cUSDCMock);
  const [vendorAddr, setVendorAddr] = useState('0x4444444444444444444444444444444444445555');
  const [escrowAmount, setEscrowAmount] = useState('2500');
  const [milestoneLabel, setMilestoneLabel] = useState('Phase 2 Smart Contract Audit Sign-off');
  const [deadlineDays, setDeadlineDays] = useState('14');
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);

  const handleDecryptPreviewPayslip = (key: string, plaintextPreviewAmount: number, withinCap: boolean) => {
    setDecryptedMap((prev) => ({
      ...prev,
      [key]: withinCap
        ? `${formatNumberUsdc(plaintextPreviewAmount)} cUSDCMock (local preview decrypt)`
        : '0.00 cUSDCMock (branchlessly zeroed — cap exceeded)',
    }));
  };

  const handleLiveDecryptHandle = async () => {
    setNotice(null);
    setBusyKey('live-decrypt');
    try {
      if (!walletAddress) throw new Error('Connect wallet to sign EIP-712 decryption permit.');
      if (walletChainId !== BSC_TESTNET_CHAIN_ID) throw new Error('Switch wallet to BSC Testnet (97).');
      if (!/^0x[a-fA-F0-9]{64}$/.test(customHandle.trim())) {
        throw new Error('Enter a valid 32-byte ciphertext handle (0x + 64 hex chars).');
      }
      if (!isValidEvmAddress(customContract)) throw new Error('Invalid contract address.');
      const publicClient = buildPublicClient(transportMode);
      const walletClient = buildWalletClient(walletAddress);
      const val = await decryptAuthorizedHandle({
        publicClient,
        walletClient,
        contractAddress: customContract.trim() as `0x${string}`,
        handle: customHandle.trim() as `0x${string}`,
      });
      setDecryptedMap((prev) => ({ ...prev, custom: String(val) }));
      setNotice({ kind: 'ok', text: `Authorized EIP-712 decrypt succeeded via @zama-fhe/sdk: ${String(val)}` });
    } catch (e) {
      setNotice({ kind: 'err', text: (e as Error).message });
    } finally {
      setBusyKey(null);
    }
  };

  const handleShare = async (runId: number, itemIndex: number) => {
    setNotice(null);
    const key = `${runId}-${itemIndex}`;
    const verifier = (shareInputs[key] || '').trim();
    if (!isValidEvmAddress(verifier)) {
      setNotice({ kind: 'err', text: 'Enter a valid verifier / lender EVM address (0x…).' });
      return;
    }

    if (!IS_LIVE_VAULT || !VEILPAY_VAULT_ADDRESS) {
      onSharePayslip(runId, itemIndex, verifier);
      setShareInputs((prev) => ({ ...prev, [key]: '' }));
      setNotice({
        kind: 'ok',
        text: `Preview ACL Updated: Granted selective read access on Run #${runId} payslip to ${shortAddress(verifier)} (only this handle — no other salaries exposed!).`,
      });
      return;
    }

    setBusyKey(`share-${key}`);
    try {
      if (!walletAddress) throw new Error('Connect recipient wallet first.');
      if (walletChainId !== BSC_TESTNET_CHAIN_ID) throw new Error('Switch to BSC Testnet (97).');
      const publicClient = buildPublicClient(transportMode);
      const walletClient = buildWalletClient(walletAddress);
      const tx = await walletClient.writeContract({
        address: VEILPAY_VAULT_ADDRESS,
        abi: VEILPAY_VAULT_ABI,
        functionName: 'sharePayslipWith',
        args: [BigInt(runId), verifier as `0x${string}`],
        account: walletAddress,
        chain: walletClient.chain,
      });
      await publicClient.waitForTransactionReceipt({ hash: tx });
      onSharePayslip(runId, itemIndex, verifier);
      setNotice({ kind: 'ok', text: `Selective disclosure tx confirmed: ${tx}` });
    } catch (e) {
      setNotice({ kind: 'err', text: (e as Error).message });
    } finally {
      setBusyKey(null);
    }
  };

  const handleCreateEscrow = async () => {
    setNotice(null);
    if (!isValidEvmAddress(vendorAddr)) {
      setNotice({ kind: 'err', text: 'Invalid vendor address.' });
      return;
    }
    const amtNum = Number(escrowAmount.replace(/,/g, ''));
    const daysNum = Math.max(1, Number(deadlineDays) || 14);
    if (!Number.isFinite(amtNum) || amtNum <= 0) {
      setNotice({ kind: 'err', text: 'Enter a valid positive escrow amount.' });
      return;
    }
    const deadlineTs = Math.floor(Date.now() / 1000) + Math.round(daysNum * 86400);

    if (!IS_LIVE_VAULT || !VEILPAY_VAULT_ADDRESS) {
      const nextId = escrows.length + 1;
      onCreateEscrow({
        id: nextId,
        vendor: vendorAddr.trim() as `0x${string}`,
        milestoneLabel: milestoneLabel.trim() || `Milestone #${nextId}`,
        milestoneHash: makeMemoHash(milestoneLabel),
        deadline: deadlineTs,
        ciphertextHandle: makePreviewHandle(`escrow:${nextId}:${vendorAddr}:${amtNum}`),
        plaintextPreviewAmount: amtNum,
        status: 'Active',
        isSimulation: true,
      });
      setNotice({
        kind: 'ok',
        text: `Preview Escrow #${nextId} created locally (${formatNumberUsdc(amtNum)} cUSDCMock encrypted handle).`,
      });
      return;
    }

    setBusyKey('create-escrow');
    try {
      if (!walletAddress) throw new Error('Connect treasurer wallet first.');
      if (walletChainId !== BSC_TESTNET_CHAIN_ID) throw new Error('Switch to BSC Testnet (97).');
      const amtBig = parseUsdcToBigInt(escrowAmount, 6);
      if (!amtBig) throw new Error('Invalid amount');
      const publicClient = buildPublicClient(transportMode);
      const walletClient = buildWalletClient(walletAddress);
      const enc = await encryptUint64ForContract({
        publicClient,
        walletClient,
        contractAddress: VEILPAY_VAULT_ADDRESS,
        userAddress: walletAddress,
        amount: amtBig,
      });
      const tx = await walletClient.writeContract({
        address: VEILPAY_VAULT_ADDRESS,
        abi: VEILPAY_VAULT_ABI,
        functionName: 'createEscrow',
        args: [vendorAddr.trim() as `0x${string}`, enc.handle, enc.inputProof, BigInt(deadlineTs), makeMemoHash(milestoneLabel)],
        account: walletAddress,
        chain: walletClient.chain,
      });
      await publicClient.waitForTransactionReceipt({ hash: tx });
      setNotice({ kind: 'ok', text: `Confidential milestone escrow created! Tx: ${tx}` });
    } catch (e) {
      setNotice({ kind: 'err', text: (e as Error).message });
    } finally {
      setBusyKey(null);
    }
  };

  const handleEscrowAction = async (id: number, action: 'release' | 'refund') => {
    setNotice(null);
    if (!IS_LIVE_VAULT || !VEILPAY_VAULT_ADDRESS) {
      onUpdateEscrowStatus(id, action === 'release' ? 'Released' : 'Refunded');
      setNotice({
        kind: 'ok',
        text: `Preview Escrow #${id} marked ${action === 'release' ? 'Released to vendor' : 'Refunded to treasury'}.`,
      });
      return;
    }
    setBusyKey(`${action}-${id}`);
    try {
      if (!walletAddress) throw new Error('Connect treasurer wallet.');
      if (walletChainId !== BSC_TESTNET_CHAIN_ID) throw new Error('Switch to BSC Testnet (97).');
      const publicClient = buildPublicClient(transportMode);
      const walletClient = buildWalletClient(walletAddress);
      const tx = await walletClient.writeContract({
        address: VEILPAY_VAULT_ADDRESS,
        abi: VEILPAY_VAULT_ABI,
        functionName: action === 'release' ? 'releaseEscrow' : 'refundEscrow',
        args: [BigInt(id)],
        account: walletAddress,
        chain: walletClient.chain,
      });
      await publicClient.waitForTransactionReceipt({ hash: tx });
      onUpdateEscrowStatus(id, action === 'release' ? 'Released' : 'Refunded');
      setNotice({ kind: 'ok', text: `Escrow #${id} ${action} confirmed! Tx: ${tx}` });
    } catch (e) {
      setNotice({ kind: 'err', text: (e as Error).message });
    } finally {
      setBusyKey(null);
    }
  };

  return (
    <div className="space-y-6">
      {notice && (
        <div
          className={`flex items-start gap-2.5 rounded-xl border p-3.5 text-xs ${
            notice.kind === 'ok'
              ? 'border-[#14F195]/40 bg-[#14F195]/10 text-[#A7FBD7]'
              : 'border-rose-500/40 bg-rose-500/10 text-rose-200'
          }`}
        >
          {notice.kind === 'ok' ? (
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#14F195]" />
          ) : (
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
          )}
          <span className="break-all font-mono">{notice.text}</span>
        </div>
      )}

      {/* Live EIP-712 Handle Decryptor */}
      <section className="rounded-2xl border border-[#9945FF]/35 bg-gradient-to-br from-[#0F172A] to-[#140F29] p-5">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="flex items-center gap-2 text-base font-bold text-white">
              <FileKey2 className="h-4 w-4 text-[#9945FF]" />
              Live On-Chain Handle Decryptor (EIP-712 + Zama KMS)
            </h2>
            <p className="mt-0.5 text-xs text-slate-400">
              Paste any authorized <code className="text-slate-300">bytes32</code> handle (e.g., your <code className="text-slate-300">cUSDCMock</code> balance handle or payslip handle) to decrypt client-side via <code className="text-slate-300">@zama-fhe/sdk</code>.
            </p>
          </div>
          <span className="rounded-full border border-[#9945FF]/40 bg-[#9945FF]/15 px-2.5 py-0.5 font-mono text-[10px] text-[#D8B8FF]">
            Zero server-side plaintext
          </span>
        </div>
        <div className="grid gap-3 md:grid-cols-12">
          <input
            type="text"
            value={customContract}
            onChange={(e) => setCustomContract(e.target.value)}
            placeholder="Contract address (default: cUSDCMock)"
            className="rounded-lg border border-[#1E293B] bg-[#0B0F1A] px-3 py-2 font-mono text-xs text-white outline-none focus:border-[#9945FF] md:col-span-4"
          />
          <input
            type="text"
            value={customHandle}
            onChange={(e) => setCustomHandle(e.target.value)}
            placeholder="0x… 64-hex ciphertext handle"
            className="rounded-lg border border-[#1E293B] bg-[#0B0F1A] px-3 py-2 font-mono text-xs text-white outline-none focus:border-[#9945FF] md:col-span-5"
          />
          <button
            type="button"
            disabled={busyKey === 'live-decrypt'}
            onClick={handleLiveDecryptHandle}
            className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-[#9945FF] px-4 py-2 text-xs font-bold text-white transition hover:brightness-110 disabled:opacity-50 md:col-span-3"
          >
            <Eye className="h-3.5 w-3.5" />
            {busyKey === 'live-decrypt' ? 'Signing & Decrypting…' : 'Sign EIP-712 & Decrypt'}
          </button>
        </div>
        {decryptedMap.custom && (
          <div className="mt-3 rounded-lg border border-[#14F195]/30 bg-[#0B0F1A] px-3 py-2 font-mono text-xs text-[#14F195]">
            Decrypted value: {decryptedMap.custom}
          </div>
        )}
      </section>

      {/* Employee Payslip Viewer */}
      <section className="rounded-2xl border border-[#1E293B] bg-[#111827] p-5">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="flex items-center gap-2 text-base font-bold text-white">
              <Lock className="h-4 w-4 text-[#14F195]" />
              Employee Payslips &amp; Selective Lender Proof
            </h3>
            <p className="text-xs text-slate-400">
              Only the recipient wallet (or a single verifier granted via <code className="text-slate-300">sharePayslipWith</code>) can decrypt a specific run handle.
            </p>
          </div>
          {!IS_LIVE_VAULT && (
            <span className="rounded-full border border-amber-400/30 bg-amber-500/10 px-2.5 py-0.5 font-mono text-[10px] text-amber-200">
              Preview Simulation Data
            </span>
          )}
        </div>

        <div className="space-y-3">
          {runs.flatMap((run) =>
            run.items.map((item, idx) => {
              const key = `${run.runId}-${idx}`;
              const revealed = decryptedMap[key];
              return (
                <div
                  key={key}
                  className="rounded-xl border border-[#1E293B] bg-[#0F172A] p-4"
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="rounded bg-[#14F195]/10 px-2 py-0.5 font-mono text-[10px] font-semibold text-[#14F195]">
                          Run #{run.runId} · Period #{run.periodId}
                        </span>
                        <span className="font-semibold text-white text-xs">{item.memoTag}</span>
                        {!item.withinCap && (
                          <span className="rounded bg-amber-500/15 px-2 py-0.5 font-mono text-[10px] text-amber-200">
                            Cap Zeroed (No Revert)
                          </span>
                        )}
                      </div>
                      <div className="mt-1.5 flex flex-wrap gap-x-4 gap-y-1 font-mono text-[11px] text-slate-400">
                        <span>Recipient: <span className="text-slate-200">{shortAddress(item.recipient)}</span></span>
                        <span title={item.ciphertextHandle}>
                          Handle: <span className="text-[#C89BFF]">{shortHandle(item.ciphertextHandle)}</span>
                        </span>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      {revealed ? (
                        <span className="rounded-lg border border-[#14F195]/40 bg-[#14F195]/10 px-3 py-1.5 font-mono text-xs font-semibold text-[#14F195]">
                          {revealed}
                        </span>
                      ) : (
                        <button
                          type="button"
                          onClick={() => handleDecryptPreviewPayslip(key, item.plaintextPreviewAmount, item.withinCap)}
                          className="inline-flex items-center gap-1.5 rounded-lg border border-[#9945FF]/40 bg-[#9945FF]/15 px-3 py-1.5 text-xs font-semibold text-[#E2CCFF] transition hover:bg-[#9945FF]/25"
                        >
                          <Eye className="h-3.5 w-3.5" />
                          Decrypt Payslip
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Selective disclosure share row */}
                  <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-[#1E293B] pt-3">
                    <div className="flex flex-wrap items-center gap-1.5 text-[10px] text-slate-400">
                      <span>Shared Verifiers (ACL):</span>
                      {item.sharedWith.length === 0 ? (
                        <span className="font-mono text-slate-500">none (private to recipient)</span>
                      ) : (
                        item.sharedWith.map((v) => (
                          <span key={v} className="rounded border border-[#14F195]/30 bg-[#14F195]/10 px-1.5 py-0.5 font-mono text-[#14F195]">
                            {shortAddress(v)}
                          </span>
                        ))
                      )}
                    </div>
                    <div className="flex items-center gap-2">
                      <input
                        type="text"
                        value={shareInputs[key] || ''}
                        onChange={(e) => setShareInputs((prev) => ({ ...prev, [key]: e.target.value }))}
                        placeholder="Lender / landlord 0x…"
                        className="w-48 rounded-lg border border-[#1E293B] bg-[#0B0F1A] px-2.5 py-1 font-mono text-[11px] text-white outline-none focus:border-[#14F195]"
                      />
                      <button
                        type="button"
                        disabled={busyKey === `share-${key}`}
                        onClick={() => handleShare(run.runId, idx)}
                        className="inline-flex items-center gap-1 rounded-lg border border-[#1E293B] bg-[#111827] px-2.5 py-1 text-[11px] font-medium text-slate-200 transition hover:border-[#14F195]/50"
                      >
                        <Share2 className="h-3 w-3 text-[#14F195]" />
                        Share Proof
                      </button>
                    </div>
                  </div>
                </div>
              );
            }),
          )}
        </div>
      </section>

      {/* Confidential Vendor Milestone Escrow */}
      <section className="rounded-2xl border border-[#1E293B] bg-[#111827] p-5">
        <div className="mb-4">
          <h3 className="flex items-center gap-2 text-base font-bold text-white">
            <Briefcase className="h-4 w-4 text-[#9945FF]" />
            Confidential Vendor Milestone Escrows
          </h3>
          <p className="text-xs text-slate-400">
            Locks encrypted <code className="text-slate-300">cUSDCMock</code> until milestone sign-off (<code className="text-slate-300">releaseEscrow</code>) or deadline expiry (<code className="text-slate-300">refundEscrow</code>). Public observers see only milestone hashes and status.
          </p>
        </div>

        <div className="mb-5 grid gap-3 rounded-xl border border-[#1E293B] bg-[#0B0F1A] p-4 md:grid-cols-12">
          <input
            type="text"
            value={vendorAddr}
            onChange={(e) => setVendorAddr(e.target.value)}
            placeholder="Vendor address (0x…)"
            className="rounded-lg border border-[#1E293B] bg-[#0F172A] px-3 py-2 font-mono text-xs text-white outline-none focus:border-[#9945FF] md:col-span-3"
          />
          <input
            type="text"
            value={milestoneLabel}
            onChange={(e) => setMilestoneLabel(e.target.value)}
            placeholder="Milestone description"
            className="rounded-lg border border-[#1E293B] bg-[#0F172A] px-3 py-2 text-xs text-white outline-none focus:border-[#9945FF] md:col-span-4"
          />
          <input
            type="text"
            value={escrowAmount}
            onChange={(e) => setEscrowAmount(e.target.value)}
            placeholder="Amount"
            className="rounded-lg border border-[#1E293B] bg-[#0F172A] px-3 py-2 font-mono text-xs text-white outline-none focus:border-[#14F195] md:col-span-2"
          />
          <input
            type="number"
            min={1}
            value={deadlineDays}
            onChange={(e) => setDeadlineDays(e.target.value)}
            placeholder="Days"
            className="rounded-lg border border-[#1E293B] bg-[#0F172A] px-3 py-2 font-mono text-xs text-white outline-none focus:border-[#14F195] md:col-span-1"
          />
          <button
            type="button"
            disabled={busyKey === 'create-escrow'}
            onClick={handleCreateEscrow}
            className="inline-flex items-center justify-center gap-1 rounded-lg bg-[#9945FF] px-3 py-2 text-xs font-bold text-white transition hover:brightness-110 disabled:opacity-50 md:col-span-2"
          >
            <Plus className="h-3.5 w-3.5" />
            Create
          </button>
        </div>

        <div className="space-y-3">
          {escrows.map((esc) => {
            const escKey = `escrow-${esc.id}`;
            return (
              <div
                key={esc.id}
                className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-[#1E293B] bg-[#0F172A] p-4"
              >
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-xs font-bold text-white">Escrow #{esc.id}</span>
                    <span className="text-xs font-medium text-slate-200">{esc.milestoneLabel}</span>
                    <span
                      className={`rounded-full px-2 py-0.5 font-mono text-[10px] font-semibold ${
                        esc.status === 'Active'
                          ? 'bg-[#9945FF]/20 text-[#D8B8FF]'
                          : esc.status === 'Released'
                            ? 'bg-[#14F195]/15 text-[#14F195]'
                            : 'bg-slate-700/60 text-slate-300'
                      }`}
                    >
                      {esc.status}
                    </span>
                  </div>
                  <div className="mt-1.5 flex flex-wrap gap-x-4 gap-y-1 font-mono text-[10px] text-slate-400">
                    <span>Vendor: {shortAddress(esc.vendor)}</span>
                    <span>Handle: <span className="text-[#C89BFF]">{shortHandle(esc.ciphertextHandle)}</span></span>
                    <span>Deadline: {new Date(esc.deadline * 1000).toISOString().slice(0, 10)}</span>
                    {decryptedMap[escKey] && <span className="text-[#14F195]">Amount: {decryptedMap[escKey]}</span>}
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {!decryptedMap[escKey] && (
                    <button
                      type="button"
                      onClick={() =>
                        setDecryptedMap((prev) => ({
                          ...prev,
                          [escKey]: `${formatNumberUsdc(esc.plaintextPreviewAmount)} cUSDCMock (preview)`,
                        }))
                      }
                      className="inline-flex items-center gap-1 rounded-lg border border-[#1E293B] bg-[#111827] px-2.5 py-1.5 text-[11px] text-slate-200 hover:border-[#9945FF]/50"
                    >
                      <Eye className="h-3 w-3 text-[#C89BFF]" />
                      Reveal
                    </button>
                  )}
                  {esc.status === 'Active' && (
                    <>
                      <button
                        type="button"
                        disabled={busyKey === `release-${esc.id}`}
                        onClick={() => handleEscrowAction(esc.id, 'release')}
                        className="inline-flex items-center gap-1 rounded-lg bg-[#14F195] px-3 py-1.5 text-[11px] font-bold text-[#052417] hover:brightness-110"
                      >
                        <CheckCircle2 className="h-3 w-3" />
                        Release
                      </button>
                      <button
                        type="button"
                        disabled={busyKey === `refund-${esc.id}`}
                        onClick={() => handleEscrowAction(esc.id, 'refund')}
                        className="inline-flex items-center gap-1 rounded-lg border border-slate-600 bg-slate-800 px-3 py-1.5 text-[11px] font-medium text-slate-200 hover:bg-slate-700"
                      >
                        <Undo2 className="h-3 w-3" />
                        Refund
                      </button>
                    </>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
}
