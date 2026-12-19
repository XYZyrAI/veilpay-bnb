import { useMemo, useState } from 'react';
import {
  RefreshCw,
  Lock,
  Plus,
  Trash2,
  Send,
  ArrowDownUp,
  CheckCircle2,
  AlertTriangle,
  ExternalLink,
  ShieldCheck,
  Activity,
} from 'lucide-react';
import type { LiveTokenTelemetry, PayrollDraftRow, PreviewPayrollRun, TransportMode } from '../types/veilpay';
import {
  BSC_TESTNET_CHAIN_ID,
  CUSDC_ABI,
  ERC20_ABI,
  IS_LIVE_VAULT,
  PUBLIC_LINKS,
  VEILPAY_VAULT_ADDRESS,
  ZAMA_BSC_TESTNET_ADDRESSES,
} from '../config/contracts';
import { VEILPAY_MAX_BATCH_SIZE, VEILPAY_VAULT_ABI } from '../config/veilpayVaultAbi';
import {
  bscScanAddressUrl,
  formatNumberUsdc,
  formatUsdc,
  isValidEvmAddress,
  makeMemoHash,
  makePreviewHandle,
  parseUsdcToBigInt,
  shortAddress,
  shortHandle,
} from '../lib/format';
import { buildPublicClient, buildWalletClient } from '../lib/chainClient';
import { encryptUint64ForContract } from '../lib/zamaClient';

interface TreasuryTabProps {
  telemetry: LiveTokenTelemetry | null;
  telemetryLoading: boolean;
  onRefreshTelemetry: () => void;
  transportMode: TransportMode;
  walletAddress: `0x${string}` | null;
  walletChainId: number | null;
  budgetCapPreview: number;
  periodSpentPreview: number;
  treasuryBalancePreview: number;
  onUpdateTreasuryPreview: (next: {
    budgetCapPreview?: number;
    periodSpentPreview?: number;
    treasuryBalancePreview?: number;
    addRun?: PreviewPayrollRun;
  }) => void;
  recentRuns: PreviewPayrollRun[];
}

const DEFAULT_ROWS: PayrollDraftRow[] = [
  { id: 'r1', recipient: '0x111111111111111111111111111111111111dead', amount: '4500', memoTag: 'Core Protocol Eng — Dec' },
  { id: 'r2', recipient: '0x222222222222222222222222222222222222beef', amount: '3200', memoTag: 'Security Audit Retainer' },
  { id: 'r3', recipient: '0x333333333333333333333333333333333333cafe', amount: '4000', memoTag: 'Bonus (tests branchless cap)' },
];

export function TreasuryTab({
  telemetry,
  telemetryLoading,
  onRefreshTelemetry,
  transportMode,
  walletAddress,
  walletChainId,
  budgetCapPreview,
  periodSpentPreview,
  treasuryBalancePreview,
  onUpdateTreasuryPreview,
  recentRuns,
}: TreasuryTabProps) {
  const [wrapAmount, setWrapAmount] = useState('1000');
  const [fundAmount, setFundAmount] = useState('5000');
  const [capInput, setCapInput] = useState(String(budgetCapPreview));
  const [rows, setRows] = useState<PayrollDraftRow[]>(DEFAULT_ROWS);
  const [actionBusy, setActionBusy] = useState<string | null>(null);
  const [actionMessage, setActionMessage] = useState<{ kind: 'ok' | 'warn' | 'err'; text: string } | null>(null);

  // Local-only branchless cap evaluation (mirrors VeilPayVault.executePayrollBatch logic)
  const batchEvaluation = useMemo(() => {
    let simTreasury = treasuryBalancePreview;
    let simSpent = periodSpentPreview;
    return rows.map((row) => {
      const amt = Number(row.amount.replace(/,/g, ''));
      const validAmt = Number.isFinite(amt) && amt > 0;
      const validAddr = isValidEvmAddress(row.recipient);
      const fitsTreasury = validAmt && amt <= simTreasury;
      const fitsCap = validAmt && simSpent + amt <= budgetCapPreview;
      const willPay = validAddr && validAmt && fitsTreasury && fitsCap;
      if (willPay) {
        simTreasury -= amt;
        simSpent += amt;
      }
      return {
        ...row,
        parsedAmount: validAmt ? amt : 0,
        validAddr,
        willPay,
        actualPay: willPay ? amt : 0,
        reason: !validAddr
          ? 'Invalid address'
          : !validAmt
            ? 'Invalid amount'
            : !fitsTreasury
              ? 'Zeroed (treasury headroom)'
              : !fitsCap
                ? 'Zeroed branchlessly (cap exceeded — no revert!)'
                : 'Paid in full (encrypted)',
      };
    });
  }, [rows, treasuryBalancePreview, periodSpentPreview, budgetCapPreview]);

  const plannedTotal = batchEvaluation.reduce((s, r) => s + r.parsedAmount, 0);
  const effectiveTotal = batchEvaluation.reduce((s, r) => s + r.actualPay, 0);

  const ensureLiveWallet = () => {
    if (!walletAddress) throw new Error('Connect MetaMask / Rabby / OKX first.');
    if (walletChainId !== BSC_TESTNET_CHAIN_ID) throw new Error('Switch wallet to BSC Testnet (chain ID 97).');
  };

  const handleWrapUsdc = async () => {
    setActionMessage(null);
    setActionBusy('wrap');
    try {
      ensureLiveWallet();
      const amount = parseUsdcToBigInt(wrapAmount, telemetry?.usdcDecimals ?? 6);
      if (!amount || amount <= 0n) throw new Error('Enter a valid positive USDC amount.');
      const publicClient = buildPublicClient(transportMode);
      const walletClient = buildWalletClient(walletAddress!);
      const usdc = ZAMA_BSC_TESTNET_ADDRESSES.USDCMock;
      const cUsdc = ZAMA_BSC_TESTNET_ADDRESSES.cUSDCMock;

      const allowance = await publicClient.readContract({
        address: usdc,
        abi: ERC20_ABI,
        functionName: 'allowance',
        args: [walletAddress!, cUsdc],
      });
      if (allowance < amount) {
        setActionMessage({ kind: 'warn', text: 'Approving USDCMock allowance for cUSDCMock wrapper…' });
        const approveTx = await walletClient.writeContract({
          address: usdc,
          abi: ERC20_ABI,
          functionName: 'approve',
          args: [cUsdc, amount],
          account: walletAddress!,
          chain: walletClient.chain,
        });
        await publicClient.waitForTransactionReceipt({ hash: approveTx });
      }
      setActionMessage({ kind: 'warn', text: 'Calling cUSDCMock.wrap(you, amount)…' });
      const wrapTx = await walletClient.writeContract({
        address: cUsdc,
        abi: CUSDC_ABI,
        functionName: 'wrap',
        args: [walletAddress!, amount],
        account: walletAddress!,
        chain: walletClient.chain,
      });
      await publicClient.waitForTransactionReceipt({ hash: wrapTx });
      setActionMessage({ kind: 'ok', text: `Wrapped ${wrapAmount} USDCMock → cUSDCMock! Tx: ${wrapTx}` });
      onRefreshTelemetry();
    } catch (e) {
      setActionMessage({ kind: 'err', text: (e as Error).message });
    } finally {
      setActionBusy(null);
    }
  };

  const handleFundTreasury = async () => {
    setActionMessage(null);
    const val = Number(fundAmount.replace(/,/g, ''));
    if (!Number.isFinite(val) || val <= 0) {
      setActionMessage({ kind: 'err', text: 'Enter a valid positive funding amount.' });
      return;
    }

    if (!IS_LIVE_VAULT || !VEILPAY_VAULT_ADDRESS) {
      onUpdateTreasuryPreview({ treasuryBalancePreview: treasuryBalancePreview + val });
      setActionMessage({
        kind: 'ok',
        text: `Preview Simulation: Added ${formatNumberUsdc(val)} cUSDCMock to local vault preview. Deploy VeilPayVault for real on-chain funding.`,
      });
      return;
    }

    setActionBusy('fund');
    try {
      ensureLiveWallet();
      const amount = parseUsdcToBigInt(fundAmount, 6);
      if (!amount) throw new Error('Invalid amount');
      const publicClient = buildPublicClient(transportMode);
      const walletClient = buildWalletClient(walletAddress!);

      const isOp = await publicClient.readContract({
        address: ZAMA_BSC_TESTNET_ADDRESSES.cUSDCMock,
        abi: CUSDC_ABI,
        functionName: 'isOperator',
        args: [walletAddress!, VEILPAY_VAULT_ADDRESS],
      });
      if (!isOp) {
        const until = Math.floor(Date.now() / 1000) + 30 * 24 * 3600;
        const opTx = await walletClient.writeContract({
          address: ZAMA_BSC_TESTNET_ADDRESSES.cUSDCMock,
          abi: CUSDC_ABI,
          functionName: 'setOperator',
          args: [VEILPAY_VAULT_ADDRESS, until],
          account: walletAddress!,
          chain: walletClient.chain,
        });
        await publicClient.waitForTransactionReceipt({ hash: opTx });
      }

      const enc = await encryptUint64ForContract({
        publicClient,
        walletClient,
        contractAddress: VEILPAY_VAULT_ADDRESS,
        userAddress: walletAddress!,
        amount,
      });

      const tx = await walletClient.writeContract({
        address: VEILPAY_VAULT_ADDRESS,
        abi: VEILPAY_VAULT_ABI,
        functionName: 'fundTreasury',
        args: [enc.handle, enc.inputProof],
        account: walletAddress!,
        chain: walletClient.chain,
      });
      await publicClient.waitForTransactionReceipt({ hash: tx });
      setActionMessage({ kind: 'ok', text: `Funded VeilPayVault on BSC Testnet! Tx: ${tx}` });
      onRefreshTelemetry();
    } catch (e) {
      setActionMessage({ kind: 'err', text: (e as Error).message });
    } finally {
      setActionBusy(null);
    }
  };

  const handleSetBudgetCap = async () => {
    setActionMessage(null);
    const val = Number(capInput.replace(/,/g, ''));
    if (!Number.isFinite(val) || val < 0) {
      setActionMessage({ kind: 'err', text: 'Enter a valid non-negative budget cap.' });
      return;
    }

    if (!IS_LIVE_VAULT || !VEILPAY_VAULT_ADDRESS) {
      onUpdateTreasuryPreview({ budgetCapPreview: val });
      setActionMessage({
        kind: 'ok',
        text: `Preview Simulation: Encrypted period cap updated to ${formatNumberUsdc(val)} cUSDCMock (local-only).`,
      });
      return;
    }

    setActionBusy('cap');
    try {
      ensureLiveWallet();
      const amount = parseUsdcToBigInt(capInput, 6);
      if (amount === null) throw new Error('Invalid cap amount');
      const publicClient = buildPublicClient(transportMode);
      const walletClient = buildWalletClient(walletAddress!);
      const enc = await encryptUint64ForContract({
        publicClient,
        walletClient,
        contractAddress: VEILPAY_VAULT_ADDRESS,
        userAddress: walletAddress!,
        amount,
      });
      const tx = await walletClient.writeContract({
        address: VEILPAY_VAULT_ADDRESS,
        abi: VEILPAY_VAULT_ABI,
        functionName: 'setBudgetCap',
        args: [enc.handle, enc.inputProof],
        account: walletAddress!,
        chain: walletClient.chain,
      });
      await publicClient.waitForTransactionReceipt({ hash: tx });
      setActionMessage({ kind: 'ok', text: `Encrypted budget cap set on-chain! Tx: ${tx}` });
    } catch (e) {
      setActionMessage({ kind: 'err', text: (e as Error).message });
    } finally {
      setActionBusy(null);
    }
  };

  const handleExecuteBatch = async () => {
    setActionMessage(null);
    if (rows.length === 0) {
      setActionMessage({ kind: 'err', text: 'Add at least one recipient row.' });
      return;
    }
    if (rows.length > VEILPAY_MAX_BATCH_SIZE) {
      setActionMessage({ kind: 'err', text: `Max ${VEILPAY_MAX_BATCH_SIZE} recipients per batch tx (Zama 5M depth HCU cap).` });
      return;
    }
    if (batchEvaluation.some((r) => !r.validAddr || r.parsedAmount <= 0)) {
      setActionMessage({ kind: 'err', text: 'Fix invalid recipient addresses or amounts before running.' });
      return;
    }

    if (!IS_LIVE_VAULT || !VEILPAY_VAULT_ADDRESS) {
      const nextRunId = recentRuns.length + 1;
      const run: PreviewPayrollRun = {
        runId: nextRunId,
        periodId: 1,
        timestamp: Math.floor(Date.now() / 1000),
        headcount: batchEvaluation.length,
        memoRoot: makeMemoHash(batchEvaluation.map((b) => b.memoTag).join('|')),
        txHashNote: 'Preview Simulation — no on-chain transaction broadcast',
        isSimulation: true,
        items: batchEvaluation.map((b, i) => ({
          recipient: b.recipient.trim() as `0x${string}`,
          memoTag: b.memoTag || `Item #${i + 1}`,
          plaintextPreviewAmount: b.actualPay,
          withinCap: b.willPay,
          ciphertextHandle: makePreviewHandle(`run:${nextRunId}:idx:${i}:${b.recipient}:${b.actualPay}`),
          sharedWith: [],
        })),
      };
      onUpdateTreasuryPreview({
        treasuryBalancePreview: Math.max(0, treasuryBalancePreview - effectiveTotal),
        periodSpentPreview: periodSpentPreview + effectiveTotal,
        addRun: run,
      });
      const zeroedCount = batchEvaluation.filter((b) => !b.willPay).length;
      setActionMessage({
        kind: 'ok',
        text: `Preview Batch #${nextRunId} executed locally: ${batchEvaluation.length - zeroedCount} paid, ${zeroedCount} zeroed branchlessly (no revert, cap preserved!). Check Payslips & Escrow tab.`,
      });
      return;
    }

    setActionBusy('batch');
    try {
      ensureLiveWallet();
      const publicClient = buildPublicClient(transportMode);
      const walletClient = buildWalletClient(walletAddress!);

      const recipients: `0x${string}`[] = [];
      const encryptedAmounts: `0x${string}`[] = [];
      const inputProofs: `0x${string}`[] = [];
      const memoHashes: `0x${string}`[] = [];

      for (const row of rows) {
        const amt = parseUsdcToBigInt(row.amount, 6);
        if (!amt) throw new Error(`Invalid amount for ${row.recipient}`);
        const enc = await encryptUint64ForContract({
          publicClient,
          walletClient,
          contractAddress: VEILPAY_VAULT_ADDRESS,
          userAddress: walletAddress!,
          amount: amt,
        });
        recipients.push(row.recipient.trim() as `0x${string}`);
        encryptedAmounts.push(enc.handle);
        inputProofs.push(enc.inputProof);
        memoHashes.push(makeMemoHash(row.memoTag));
      }

      const tx = await walletClient.writeContract({
        address: VEILPAY_VAULT_ADDRESS,
        abi: VEILPAY_VAULT_ABI,
        functionName: 'executePayrollBatch',
        args: [recipients, encryptedAmounts, inputProofs, memoHashes],
        account: walletAddress!,
        chain: walletClient.chain,
      });
      await publicClient.waitForTransactionReceipt({ hash: tx });
      setActionMessage({ kind: 'ok', text: `Confidential payroll batch mined on BSC Testnet! Tx: ${tx}` });
      onRefreshTelemetry();
    } catch (e) {
      setActionMessage({ kind: 'err', text: (e as Error).message });
    } finally {
      setActionBusy(null);
    }
  };

  return (
    <div className="space-y-6">
      {/* Live BSC Testnet Telemetry Strip */}
      <section className="rounded-2xl border border-[#1E293B] bg-[#0F172A]/90 p-5 shadow-lg">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <Activity className="h-4 w-4 text-[#14F195]" />
              <h2 className="text-sm font-semibold uppercase tracking-wider text-slate-200">
                Live BSC Testnet Contract Telemetry
              </h2>
              <span className="rounded-full border border-[#14F195]/30 bg-[#14F195]/10 px-2 py-0.5 font-mono text-[10px] text-[#14F195]">
                REAL eth_call · via {transportMode === 'clearnet' ? 'Clearnet' : transportMode === 'nym' ? 'Nym Mixnet' : 'Strict Nym'}
              </span>
            </div>
            <p className="mt-0.5 text-xs text-slate-400">
              Directly queries Sourcify-verified <code className="text-slate-300">cUSDCMock</code> &amp; <code className="text-slate-300">USDCMock</code> on chain ID 97.
            </p>
          </div>
          <button
            type="button"
            onClick={onRefreshTelemetry}
            disabled={telemetryLoading}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#1E293B] bg-[#111827] px-3 py-1.5 text-xs font-medium text-slate-200 transition hover:border-[#14F195]/50 disabled:opacity-50"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${telemetryLoading ? 'animate-spin text-[#14F195]' : ''}`} />
            {telemetryLoading ? 'Querying…' : 'Refresh Live Reads'}
          </button>
        </div>

        {telemetry?.error && (
          <div className="mb-4 flex items-start gap-2 rounded-xl border border-rose-500/35 bg-rose-500/10 p-3 text-xs text-rose-200">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
            <div>
              <strong className="font-semibold">RPC read blocked or failed:</strong> {telemetry.error}
            </div>
          </div>
        )}

        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div className="rounded-xl border border-[#1E293B] bg-[#111827] p-3.5">
            <div className="text-[11px] font-medium text-slate-400">BSC Testnet Block</div>
            <div className="mt-1 font-mono text-xl font-bold text-white">
              {telemetry?.blockNumber ? `#${telemetry.blockNumber.toLocaleString()}` : '—'}
            </div>
            <div className="mt-1 font-mono text-[10px] text-slate-500">
              {telemetry ? `${telemetry.latencyMs}ms · ${telemetry.fetchedVia}` : 'Awaiting read'}
            </div>
          </div>

          <div className="rounded-xl border border-[#1E293B] bg-[#111827] p-3.5">
            <div className="flex items-center justify-between text-[11px] font-medium text-slate-400">
              <span>cUSDCMock (ERC-7984)</span>
              <a
                href={bscScanAddressUrl(ZAMA_BSC_TESTNET_ADDRESSES.cUSDCMock)}
                target="_blank"
                rel="noreferrer"
                className="text-[#14F195] hover:underline"
              >
                <ExternalLink className="h-3 w-3" />
              </a>
            </div>
            <div className="mt-1 font-mono text-sm font-semibold text-[#14F195]">
              {telemetry?.cUsdcSymbol ?? 'cUSDCMock'} · ID {telemetry?.protocolId?.toString() ?? '10001'}
            </div>
            <div className="mt-1 font-mono text-[10px] text-slate-500">
              Rate: {telemetry?.cUsdcRate?.toString() ?? '1'}:1 · {telemetry?.paused ? 'PAUSED' : 'ACTIVE'}
            </div>
          </div>

          <div className="rounded-xl border border-[#1E293B] bg-[#111827] p-3.5">
            <div className="text-[11px] font-medium text-slate-400">Encrypted Total Supply Handle</div>
            <div className="mt-1 font-mono text-xs font-medium text-[#C89BFF]" title={telemetry?.totalSupplyHandle ?? ''}>
              {shortHandle(telemetry?.totalSupplyHandle)}
            </div>
            <div className="mt-1 font-mono text-[10px] text-slate-500">
              Inferred wrapped: {formatUsdc(telemetry?.inferredTotalSupply, telemetry?.cUsdcDecimals ?? 6)}
            </div>
          </div>

          <div className="rounded-xl border border-[#1E293B] bg-[#111827] p-3.5">
            <div className="flex items-center justify-between text-[11px] font-medium text-slate-400">
              <span>USDCMock Supply</span>
              <a
                href={bscScanAddressUrl(ZAMA_BSC_TESTNET_ADDRESSES.USDCMock)}
                target="_blank"
                rel="noreferrer"
                className="text-slate-400 hover:text-white"
              >
                <ExternalLink className="h-3 w-3" />
              </a>
            </div>
            <div className="mt-1 font-mono text-xl font-bold text-white">
              {formatUsdc(telemetry?.usdcTotalSupply, telemetry?.usdcDecimals ?? 6)}
            </div>
            <div className="mt-1 font-mono text-[10px] text-slate-500">
              {walletAddress
                ? `Your bal: ${formatUsdc(telemetry?.walletUsdcBalance, telemetry?.usdcDecimals ?? 6)} USDC`
                : 'Connect wallet for balances'}
            </div>
          </div>
        </div>
      </section>

      {actionMessage && (
        <div
          className={`flex items-start gap-2.5 rounded-xl border p-3.5 text-xs ${
            actionMessage.kind === 'ok'
              ? 'border-[#14F195]/40 bg-[#14F195]/10 text-[#A7FBD7]'
              : actionMessage.kind === 'warn'
                ? 'border-amber-400/40 bg-amber-500/10 text-amber-200'
                : 'border-rose-500/40 bg-rose-500/10 text-rose-200'
          }`}
        >
          {actionMessage.kind === 'ok' ? (
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#14F195]" />
          ) : (
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
          )}
          <span className="break-all font-mono">{actionMessage.text}</span>
        </div>
      )}

      {/* Vault Controls Grid */}
      <div className="grid gap-5 lg:grid-cols-3">
        {/* Wrap Helper */}
        <div className="rounded-2xl border border-[#1E293B] bg-[#111827] p-5">
          <div className="mb-3 flex items-center justify-between">
            <h3 className="flex items-center gap-2 text-sm font-semibold text-white">
              <ArrowDownUp className="h-4 w-4 text-[#14F195]" />
              Wrap USDCMock → cUSDCMock
            </h3>
            <span className="rounded border border-[#14F195]/30 bg-[#14F195]/10 px-1.5 py-0.5 font-mono text-[10px] text-[#14F195]">
              LIVE ERC-7984
            </span>
          </div>
          <p className="mb-3 text-xs text-slate-400">
            Shields public <code className="text-slate-300">USDCMock</code> into encrypted <code className="text-slate-300">cUSDCMock</code> at 1:1 rate. Need tBNB gas?{' '}
            <a href={PUBLIC_LINKS.faucetBnb} target="_blank" rel="noreferrer" className="text-[#14F195] hover:underline">
              Faucet ↗
            </a>
          </p>
          <div className="space-y-2.5">
            <input
              type="text"
              value={wrapAmount}
              onChange={(e) => setWrapAmount(e.target.value)}
              placeholder="1000"
              className="w-full rounded-lg border border-[#1E293B] bg-[#0B0F1A] px-3 py-2 font-mono text-sm text-white outline-none focus:border-[#14F195]"
            />
            <button
              type="button"
              disabled={actionBusy === 'wrap'}
              onClick={handleWrapUsdc}
              className="w-full rounded-lg bg-[#14F195] px-4 py-2 text-xs font-bold text-[#052417] transition hover:brightness-110 disabled:opacity-50"
            >
              {actionBusy === 'wrap' ? 'Wrapping…' : 'Approve & Wrap cUSDCMock'}
            </button>
            {walletAddress && telemetry?.walletCUsdcHandle && (
              <div className="rounded-lg border border-[#1E293B] bg-[#0B0F1A] px-3 py-2 font-mono text-[10px] text-slate-400">
                Your cUSDC Handle: <span className="text-[#C89BFF]">{shortHandle(telemetry.walletCUsdcHandle)}</span>
              </div>
            )}
          </div>
        </div>

        {/* Fund Treasury */}
        <div className="rounded-2xl border border-[#1E293B] bg-[#111827] p-5">
          <div className="mb-3 flex items-center justify-between">
            <h3 className="flex items-center gap-2 text-sm font-semibold text-white">
              <Lock className="h-4 w-4 text-[#9945FF]" />
              Fund Confidential Treasury
            </h3>
            <span className="rounded border border-amber-400/30 bg-amber-500/10 px-1.5 py-0.5 font-mono text-[10px] text-amber-200">
              {IS_LIVE_VAULT ? 'ON-CHAIN' : 'PREVIEW'}
            </span>
          </div>
          <p className="mb-3 text-xs text-slate-400">
            Encrypts deposit as <code className="text-slate-300">externalEuint64</code> and pulls via <code className="text-slate-300">confidentialTransferFrom</code>.
          </p>
          <div className="mb-3 rounded-lg border border-[#1E293B] bg-[#0B0F1A] p-3">
            <div className="text-[10px] uppercase tracking-wider text-slate-500">Vault Balance (Owner-Only Decrypt)</div>
            <div className="mt-0.5 font-mono text-lg font-bold text-[#14F195]">
              {formatNumberUsdc(treasuryBalancePreview)} <span className="text-xs text-slate-400">cUSDCMock</span>
            </div>
            <div className="mt-0.5 font-mono text-[10px] text-slate-500">
              Ciphertext: {shortHandle(makePreviewHandle(`treasury:${treasuryBalancePreview}`))}
            </div>
          </div>
          <div className="flex gap-2">
            <input
              type="text"
              value={fundAmount}
              onChange={(e) => setFundAmount(e.target.value)}
              className="w-full rounded-lg border border-[#1E293B] bg-[#0B0F1A] px-3 py-2 font-mono text-sm text-white outline-none focus:border-[#9945FF]"
            />
            <button
              type="button"
              disabled={actionBusy === 'fund'}
              onClick={handleFundTreasury}
              className="shrink-0 rounded-lg bg-[#9945FF] px-4 py-2 text-xs font-bold text-white transition hover:brightness-110 disabled:opacity-50"
            >
              {actionBusy === 'fund' ? 'Funding…' : 'Fund'}
            </button>
          </div>
        </div>

        {/* Encrypted Budget Cap */}
        <div className="rounded-2xl border border-[#1E293B] bg-[#111827] p-5">
          <div className="mb-3 flex items-center justify-between">
            <h3 className="flex items-center gap-2 text-sm font-semibold text-white">
              <ShieldCheck className="h-4 w-4 text-[#14F195]" />
              Encrypted Period Budget Cap
            </h3>
            <span className="rounded border border-[#9945FF]/30 bg-[#9945FF]/10 px-1.5 py-0.5 font-mono text-[10px] text-[#C89BFF]">
              euint64
            </span>
          </div>
          <p className="mb-3 text-xs text-slate-400">
            Over-budget salaries are zeroed via branchless <code className="text-slate-300">FHE.select</code> — no revert, no leaked cap.
          </p>
          <div className="mb-3 rounded-lg border border-[#1E293B] bg-[#0B0F1A] p-3">
            <div className="flex justify-between text-[11px] text-slate-400">
              <span>Period #1 Cap</span>
              <span className="font-mono text-white">{formatNumberUsdc(budgetCapPreview)}</span>
            </div>
            <div className="mt-1 flex justify-between text-[11px] text-slate-400">
              <span>Period Spent</span>
              <span className="font-mono text-[#14F195]">{formatNumberUsdc(periodSpentPreview)}</span>
            </div>
            <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-slate-800">
              <div
                className="h-full rounded-full bg-gradient-to-r from-[#14F195] to-[#9945FF] transition-all"
                style={{ width: `${Math.min(100, budgetCapPreview > 0 ? (periodSpentPreview / budgetCapPreview) * 100 : 0)}%` }}
              />
            </div>
          </div>
          <div className="flex gap-2">
            <input
              type="text"
              value={capInput}
              onChange={(e) => setCapInput(e.target.value)}
              className="w-full rounded-lg border border-[#1E293B] bg-[#0B0F1A] px-3 py-2 font-mono text-sm text-white outline-none focus:border-[#14F195]"
            />
            <button
              type="button"
              disabled={actionBusy === 'cap'}
              onClick={handleSetBudgetCap}
              className="shrink-0 rounded-lg border border-[#14F195]/50 bg-[#14F195]/15 px-3.5 py-2 text-xs font-bold text-[#14F195] transition hover:bg-[#14F195]/25 disabled:opacity-50"
            >
              {actionBusy === 'cap' ? 'Saving…' : 'Set Cap'}
            </button>
          </div>
        </div>
      </div>

      {/* Confidential Batch Payroll Composer */}
      <section className="rounded-2xl border border-[#1E293B] bg-[#111827] p-5">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="text-base font-bold text-white">Confidential Batch Payroll Composer</h3>
              <span className="rounded border border-[#9945FF]/35 bg-[#9945FF]/15 px-1.5 py-0.5 font-mono text-[10px] text-[#D8B8FF]">
                {rows.length}/{VEILPAY_MAX_BATCH_SIZE} max · 91.8% depth HCU @ n=7
              </span>
            </div>
            <p className="text-xs text-slate-400">
              Default row #3 intentionally tests <strong className="text-[#C89BFF]">branchless budget-cap enforcement</strong> against a 10,000 cap (no revert, zero salary leak!).
            </p>
          </div>
          <button
            type="button"
            disabled={rows.length >= VEILPAY_MAX_BATCH_SIZE}
            onClick={() =>
              setRows((prev) =>
                prev.length >= VEILPAY_MAX_BATCH_SIZE
                  ? prev
                  : [
                      ...prev,
                      {
                        id: `r-${Date.now()}`,
                        recipient: '',
                        amount: '1000',
                        memoTag: `Contributor #${prev.length + 1}`,
                      },
                    ],
              )
            }
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#1E293B] bg-[#0F172A] px-3 py-1.5 text-xs font-medium text-slate-200 transition hover:border-[#14F195]/50 disabled:cursor-not-allowed disabled:opacity-45"
          >
            <Plus className="h-3.5 w-3.5 text-[#14F195]" />
            {rows.length >= VEILPAY_MAX_BATCH_SIZE ? `Batch Limit (${VEILPAY_MAX_BATCH_SIZE})` : 'Add Recipient'}
          </button>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full min-w-[720px] text-left text-xs">
            <thead>
              <tr className="border-b border-[#1E293B] text-[10px] uppercase tracking-wider text-slate-500">
                <th className="pb-2.5 pr-3">Recipient Address</th>
                <th className="pb-2.5 pr-3 w-36">Amount (cUSDC)</th>
                <th className="pb-2.5 pr-3">Memo Tag (hashed on-chain)</th>
                <th className="pb-2.5 pr-3">Branchless Cap Check</th>
                <th className="pb-2.5 text-right w-10"></th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#1E293B]/60">
              {rows.map((row, idx) => {
                const evalRow = batchEvaluation[idx];
                return (
                  <tr key={row.id} className="align-middle">
                    <td className="py-2.5 pr-3">
                      <input
                        type="text"
                        value={row.recipient}
                        onChange={(e) =>
                          setRows((prev) =>
                            prev.map((r) => (r.id === row.id ? { ...r, recipient: e.target.value } : r)),
                          )
                        }
                        placeholder="0x…"
                        className={`w-full rounded-lg border bg-[#0B0F1A] px-2.5 py-1.5 font-mono text-xs text-white outline-none ${
                          evalRow.validAddr ? 'border-[#1E293B] focus:border-[#14F195]' : 'border-rose-500/60'
                        }`}
                      />
                    </td>
                    <td className="py-2.5 pr-3">
                      <input
                        type="text"
                        value={row.amount}
                        onChange={(e) =>
                          setRows((prev) =>
                            prev.map((r) => (r.id === row.id ? { ...r, amount: e.target.value } : r)),
                          )
                        }
                        className="w-full rounded-lg border border-[#1E293B] bg-[#0B0F1A] px-2.5 py-1.5 font-mono text-xs text-white outline-none focus:border-[#14F195]"
                      />
                    </td>
                    <td className="py-2.5 pr-3">
                      <input
                        type="text"
                        value={row.memoTag}
                        onChange={(e) =>
                          setRows((prev) =>
                            prev.map((r) => (r.id === row.id ? { ...r, memoTag: e.target.value } : r)),
                          )
                        }
                        className="w-full rounded-lg border border-[#1E293B] bg-[#0B0F1A] px-2.5 py-1.5 text-xs text-slate-200 outline-none focus:border-[#9945FF]"
                      />
                    </td>
                    <td className="py-2.5 pr-3">
                      <span
                        className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-medium ${
                          evalRow.willPay
                            ? 'border-[#14F195]/30 bg-[#14F195]/10 text-[#14F195]'
                            : 'border-amber-400/30 bg-amber-500/10 text-amber-200'
                        }`}
                      >
                        {evalRow.willPay ? '✓' : '⊘'} {evalRow.reason}
                      </span>
                    </td>
                    <td className="py-2.5 text-right">
                      <button
                        type="button"
                        onClick={() => setRows((prev) => prev.filter((r) => r.id !== row.id))}
                        className="rounded p-1.5 text-slate-500 transition hover:bg-rose-500/15 hover:text-rose-300"
                        title="Remove row"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        <div className="mt-4 flex flex-wrap items-center justify-between gap-4 border-t border-[#1E293B] pt-4">
          <div className="flex flex-wrap gap-6 text-xs">
            <div>
              <span className="text-slate-500">Requested Sum (local only): </span>
              <span className="font-mono font-semibold text-white">{formatNumberUsdc(plannedTotal)} cUSDC</span>
            </div>
            <div>
              <span className="text-slate-500">Branchless Effective Payout: </span>
              <span className="font-mono font-semibold text-[#14F195]">{formatNumberUsdc(effectiveTotal)} cUSDC</span>
            </div>
            <div>
              <span className="text-slate-500">Visible On-Chain: </span>
              <span className="font-mono text-[#C89BFF]">{rows.length} handles + 0 plaintext amounts</span>
            </div>
          </div>

          <button
            type="button"
            disabled={actionBusy === 'batch'}
            onClick={handleExecuteBatch}
            className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-[#14F195] to-[#0AD885] px-5 py-2.5 text-xs font-bold text-[#052417] shadow-[0_0_24px_rgba(20,241,149,0.2)] transition hover:brightness-110 disabled:opacity-50"
          >
            <Send className="h-3.5 w-3.5" />
            {actionBusy === 'batch'
              ? 'Encrypting & Broadcasting…'
              : IS_LIVE_VAULT
                ? 'Encrypt & Execute Batch on BSC Testnet'
                : 'Simulate Confidential Batch (Preview)'}
          </button>
        </div>

        {recentRuns.length > 0 && (
          <div className="mt-5 rounded-xl border border-[#1E293B] bg-[#0B0F1A] p-4">
            <div className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
              Recent Payroll Runs ({recentRuns.length})
            </div>
            <div className="space-y-2">
              {recentRuns.map((run) => (
                <div
                  key={run.runId}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[#1E293B]/80 bg-[#0F172A] px-3 py-2 text-xs"
                >
                  <div className="flex items-center gap-2.5">
                    <span className="font-mono font-bold text-white">Run #{run.runId}</span>
                    <span className="rounded bg-[#9945FF]/15 px-1.5 py-0.5 font-mono text-[10px] text-[#C89BFF]">
                      {run.headcount} recipients
                    </span>
                    <span className="rounded bg-amber-500/10 px-1.5 py-0.5 font-mono text-[10px] text-amber-200">
                      {run.isSimulation ? 'Preview Simulation' : 'On-Chain'}
                    </span>
                  </div>
                  <div className="font-mono text-[10px] text-slate-400">
                    memoRoot: {shortHandle(run.memoRoot)} · sample: {shortAddress(run.items[0]?.recipient)}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </section>
    </div>
  );
}
