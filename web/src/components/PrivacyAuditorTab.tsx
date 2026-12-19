import { useState } from 'react';
import { ShieldCheck, Lock, Eye, EyeOff, Radio, UserCheck, UserX, CheckCircle2, AlertTriangle } from 'lucide-react';
import type { TransportMode } from '../types/veilpay';
import { BSC_TESTNET_CHAIN_ID, IS_LIVE_VAULT, VEILPAY_VAULT_ADDRESS } from '../config/contracts';
import { VEILPAY_VAULT_ABI } from '../config/veilpayVaultAbi';
import { isValidEvmAddress, shortAddress } from '../lib/format';
import { buildPublicClient, buildWalletClient } from '../lib/chainClient';

type Perspective = 'all' | 'public' | 'owner' | 'recipient' | 'auditor' | 'verifier';

interface PrivacyRow {
  field: string;
  onChain: string;
  publicView: 'Visible' | 'Ciphertext Only' | 'Hidden by Nym';
  owner: boolean;
  recipient: boolean;
  auditor: boolean;
  verifier: boolean;
  hiddenByNym: boolean;
  note: string;
}

const MATRIX_ROWS: PrivacyRow[] = [
  {
    field: 'Individual employee salary',
    onChain: 'Encrypted (euint64)',
    publicView: 'Ciphertext Only',
    owner: true,
    recipient: true,
    auditor: false,
    verifier: true, // only if explicitly shared for that single runId
    hiddenByNym: false,
    note: 'Auditor NEVER sees individual salaries unless recipient explicitly delegates or owner grants per-recipient access.',
  },
  {
    field: 'Treasury balance (_treasuryBalance)',
    onChain: 'Encrypted (euint64)',
    publicView: 'Ciphertext Only',
    owner: true,
    recipient: false,
    auditor: true,
    verifier: false,
    hiddenByNym: false,
    note: 'Prevents competitors from tracking runway, burn rate, or treasury deposits on BscScan.',
  },
  {
    field: 'Period budget cap (_budgetCap)',
    onChain: 'Encrypted (euint64)',
    publicView: 'Ciphertext Only',
    owner: true,
    recipient: false,
    auditor: false,
    verifier: false,
    hiddenByNym: false,
    note: 'Branchless FHE.select zeroes over-cap items without reverting — cap value never leaks via error signals.',
  },
  {
    field: 'Aggregate period spend (_periodSpent[id])',
    onChain: 'Encrypted (euint64)',
    publicView: 'Ciphertext Only',
    owner: true,
    recipient: false,
    auditor: true,
    verifier: false,
    hiddenByNym: false,
    note: 'Designated auditor decrypts aggregate totals when autoShareAggregate is enabled OR after grantAuditorPeriodAccess(periodId).',
  },
  {
    field: 'Vendor escrow amount',
    onChain: 'Encrypted (euint64)',
    publicView: 'Ciphertext Only',
    owner: true,
    recipient: true,
    auditor: false,
    verifier: false,
    hiddenByNym: false,
    note: 'Bidding competitors cannot spy on vendor contract pricing while milestone is locked.',
  },
  {
    field: 'Payroll run metadata (headcount, memoRoot, ts)',
    onChain: 'Public calldata / event',
    publicView: 'Visible',
    owner: true,
    recipient: true,
    auditor: true,
    verifier: true,
    hiddenByNym: false,
    note: 'Addresses & timing remain public on BSC Testnet (disclosed honestly — Zama FHE hides amounts & logic).',
  },
  {
    field: 'RPC caller IP, geolocation & query timing',
    onChain: 'Off-chain metadata',
    publicView: 'Hidden by Nym',
    owner: false,
    recipient: false,
    auditor: false,
    verifier: false,
    hiddenByNym: true,
    note: 'Masked by @nymproject/mix-fetch 3-hop Sphinx mixnet + IPR exit gateway (strict fail-closed guard).',
  },
  {
    field: 'Zama Relayer decrypt-request correlation',
    onChain: 'Off-chain metadata',
    publicView: 'Hidden by Nym',
    owner: false,
    recipient: false,
    auditor: false,
    verifier: false,
    hiddenByNym: true,
    note: 'Origin TLS terminates inside the Nym exit IPR so the relayer never sees the employee home IP.',
  },
];

interface PrivacyAuditorTabProps {
  transportMode: TransportMode;
  walletAddress: `0x${string}` | null;
  walletChainId: number | null;
  auditorAddress: string;
  auditorGrantedPeriods: number[];
  onUpdateAuditor: (addr: string, grantedPeriods: number[]) => void;
}

export function PrivacyAuditorTab({
  transportMode,
  walletAddress,
  walletChainId,
  auditorAddress,
  auditorGrantedPeriods,
  onUpdateAuditor,
}: PrivacyAuditorTabProps) {
  const [perspective, setPerspective] = useState<Perspective>('all');
  const [auditorInput, setAuditorInput] = useState(auditorAddress || '0x5555555555555555555555555555555555556666');
  const [autoShareAggregate, setAutoShareAggregate] = useState(true);
  const [periodInput, setPeriodInput] = useState('1');
  const [busy, setBusy] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);

  const visibleRows = MATRIX_ROWS.filter((row) => {
    if (perspective === 'all') return true;
    if (perspective === 'public') return row.publicView === 'Visible';
    if (perspective === 'owner') return row.owner;
    if (perspective === 'recipient') return row.recipient;
    if (perspective === 'auditor') return row.auditor;
    if (perspective === 'verifier') return row.verifier;
    return true;
  });

  const handleSetAuditor = async () => {
    setNotice(null);
    if (!isValidEvmAddress(auditorInput)) {
      setNotice({ kind: 'err', text: 'Enter a valid auditor EVM address.' });
      return;
    }
    if (!IS_LIVE_VAULT || !VEILPAY_VAULT_ADDRESS) {
      onUpdateAuditor(auditorInput.trim(), auditorGrantedPeriods);
      setNotice({
        kind: 'ok',
        text: `Preview ACL: Designated auditor set to ${shortAddress(auditorInput)} (autoShareAggregate=${autoShareAggregate}).`,
      });
      return;
    }
    setBusy('set');
    try {
      if (!walletAddress) throw new Error('Connect owner wallet first.');
      if (walletChainId !== BSC_TESTNET_CHAIN_ID) throw new Error('Switch to BSC Testnet (97).');
      const publicClient = buildPublicClient(transportMode);
      const walletClient = buildWalletClient(walletAddress);
      const tx = await walletClient.writeContract({
        address: VEILPAY_VAULT_ADDRESS,
        abi: VEILPAY_VAULT_ABI,
        functionName: 'setAuditor',
        args: [auditorInput.trim() as `0x${string}`, autoShareAggregate],
        account: walletAddress,
        chain: walletClient.chain,
      });
      await publicClient.waitForTransactionReceipt({ hash: tx });
      onUpdateAuditor(auditorInput.trim(), auditorGrantedPeriods);
      setNotice({ kind: 'ok', text: `On-chain auditor updated! Tx: ${tx}` });
    } catch (e) {
      setNotice({ kind: 'err', text: (e as Error).message });
    } finally {
      setBusy(null);
    }
  };

  const handleGrantPeriod = async () => {
    setNotice(null);
    const pId = Math.max(1, parseInt(periodInput, 10) || 1);
    if (!auditorAddress) {
      setNotice({ kind: 'err', text: 'Designate an auditor first.' });
      return;
    }
    if (!IS_LIVE_VAULT || !VEILPAY_VAULT_ADDRESS) {
      const next = auditorGrantedPeriods.includes(pId) ? auditorGrantedPeriods : [...auditorGrantedPeriods, pId];
      onUpdateAuditor(auditorAddress, next);
      setNotice({
        kind: 'ok',
        text: `Preview ACL: Auditor granted aggregate decrypt access for Period #${pId} (individual salaries stay sealed!).`,
      });
      return;
    }
    setBusy('grant');
    try {
      if (!walletAddress) throw new Error('Connect owner wallet first.');
      if (walletChainId !== BSC_TESTNET_CHAIN_ID) throw new Error('Switch to BSC Testnet (97).');
      const publicClient = buildPublicClient(transportMode);
      const walletClient = buildWalletClient(walletAddress);
      const tx = await walletClient.writeContract({
        address: VEILPAY_VAULT_ADDRESS,
        abi: VEILPAY_VAULT_ABI,
        functionName: 'grantAuditorPeriodAccess',
        args: [BigInt(pId)],
        account: walletAddress,
        chain: walletClient.chain,
      });
      await publicClient.waitForTransactionReceipt({ hash: tx });
      const next = auditorGrantedPeriods.includes(pId) ? auditorGrantedPeriods : [...auditorGrantedPeriods, pId];
      onUpdateAuditor(auditorAddress, next);
      setNotice({ kind: 'ok', text: `Granted auditor period #${pId} ACL! Tx: ${tx}` });
    } catch (e) {
      setNotice({ kind: 'err', text: (e as Error).message });
    } finally {
      setBusy(null);
    }
  };

  const handleRevokeAuditor = async () => {
    setNotice(null);
    if (!IS_LIVE_VAULT || !VEILPAY_VAULT_ADDRESS) {
      onUpdateAuditor('', []);
      setNotice({ kind: 'ok', text: 'Preview ACL: Auditor revoked for future ciphertexts & period totals.' });
      return;
    }
    setBusy('revoke');
    try {
      if (!walletAddress) throw new Error('Connect owner wallet first.');
      if (walletChainId !== BSC_TESTNET_CHAIN_ID) throw new Error('Switch to BSC Testnet (97).');
      const publicClient = buildPublicClient(transportMode);
      const walletClient = buildWalletClient(walletAddress);
      const tx = await walletClient.writeContract({
        address: VEILPAY_VAULT_ADDRESS,
        abi: VEILPAY_VAULT_ABI,
        functionName: 'revokeAuditor',
        args: [],
        account: walletAddress,
        chain: walletClient.chain,
      });
      await publicClient.waitForTransactionReceipt({ hash: tx });
      onUpdateAuditor('', []);
      setNotice({ kind: 'ok', text: `Auditor revoked on-chain! Tx: ${tx}` });
    } catch (e) {
      setNotice({ kind: 'err', text: (e as Error).message });
    } finally {
      setBusy(null);
    }
  };

  const cellBadge = (allowed: boolean, partial = false) =>
    allowed ? (
      <span className="inline-flex h-6 w-6 items-center justify-center rounded-full border border-[#14F195]/40 bg-[#14F195]/15 text-[#14F195]" title={partial ? 'Only when explicitly shared' : 'Authorized via FHE.allow'}>
        <Eye className="h-3.5 w-3.5" />
      </span>
    ) : (
      <span className="inline-flex h-6 w-6 items-center justify-center rounded-full border border-slate-700 bg-slate-900 text-slate-600" title="Denied by ACL / encrypted">
        <EyeOff className="h-3 w-3" />
      </span>
    );

  return (
    <div className="space-y-6">
      {/* Perspective filter + Matrix */}
      <section className="rounded-2xl border border-[#1E293B] bg-[#111827] p-5">
        <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="flex items-center gap-2 text-base font-bold text-white">
              <ShieldCheck className="h-5 w-5 text-[#14F195]" />
              Confidentiality &amp; Decryption Matrix
            </h2>
            <p className="mt-1 text-xs text-slate-400">
              Exact answer to Zama&apos;s core judging rubric: <strong className="text-slate-200">what stays public</strong>, <strong className="text-[#C89BFF]">what stays encrypted</strong>, <strong className="text-[#14F195]">who can decrypt it</strong>, and <strong className="text-emerald-300">what Nym Mixnet hides over the wire</strong>.
            </p>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {(
              [
                ['all', 'All Fields'],
                ['public', 'Public BscScan'],
                ['owner', 'Treasurer'],
                ['recipient', 'Employee / Vendor'],
                ['auditor', 'Compliance Auditor'],
                ['verifier', 'Shared Verifier'],
              ] as [Perspective, string][]
            ).map(([id, label]) => (
              <button
                key={id}
                type="button"
                onClick={() => setPerspective(id)}
                className={`rounded-lg border px-2.5 py-1 text-[11px] font-medium transition ${
                  perspective === id
                    ? 'border-[#9945FF]/60 bg-[#9945FF]/20 text-white'
                    : 'border-[#1E293B] bg-[#0F172A] text-slate-400 hover:text-slate-200'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full min-w-[780px] text-left text-xs">
            <thead>
              <tr className="border-b border-[#1E293B] text-[10px] uppercase tracking-wider text-slate-500">
                <th className="pb-3 pr-3">Data / Metadata Field</th>
                <th className="pb-3 pr-3">On-Chain / Wire Layer</th>
                <th className="pb-3 pr-3">Public Observer</th>
                <th className="pb-3 px-3 text-center whitespace-nowrap">Owner</th>
                <th className="pb-3 px-3 text-center whitespace-nowrap">Recipient</th>
                <th className="pb-3 px-3 text-center whitespace-nowrap">Auditor</th>
                <th className="pb-3 px-3 text-center whitespace-nowrap">Verifier*</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#1E293B]/60">
              {visibleRows.map((row) => (
                <tr key={row.field} className="align-top transition hover:bg-[#0F172A]/60">
                  <td className="py-3 pr-3">
                    <div className="font-semibold text-white">{row.field}</div>
                    <div className="mt-0.5 text-[11px] text-slate-400">{row.note}</div>
                  </td>
                  <td className="py-3 pr-3 font-mono text-[11px]">
                    {row.hiddenByNym ? (
                      <span className="inline-flex items-center gap-1 rounded border border-[#14F195]/30 bg-[#14F195]/10 px-2 py-0.5 text-[#14F195]">
                        <Radio className="h-3 w-3" /> {row.onChain}
                      </span>
                    ) : row.publicView === 'Ciphertext Only' ? (
                      <span className="inline-flex items-center gap-1 rounded border border-[#9945FF]/35 bg-[#9945FF]/15 px-2 py-0.5 text-[#D8B8FF]">
                        <Lock className="h-3 w-3" /> {row.onChain}
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 rounded border border-slate-600 bg-slate-800/70 px-2 py-0.5 text-slate-300">
                        {row.onChain}
                      </span>
                    )}
                  </td>
                  <td className="py-3 pr-3">
                    <span
                      className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                        row.publicView === 'Visible'
                          ? 'bg-amber-500/15 text-amber-200'
                          : row.publicView === 'Hidden by Nym'
                            ? 'bg-[#14F195]/15 text-[#14F195]'
                            : 'bg-[#9945FF]/15 text-[#D8B8FF]'
                      }`}
                    >
                      {row.publicView}
                    </span>
                  </td>
                  <td className="py-3 text-center">{cellBadge(row.owner)}</td>
                  <td className="py-3 text-center">{cellBadge(row.recipient)}</td>
                  <td className="py-3 text-center">{cellBadge(row.auditor)}</td>
                  <td className="py-3 text-center">{cellBadge(row.verifier, row.field.includes('salary'))}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="mt-3 text-[11px] text-slate-500">
          * Verifier access for a single payslip is strictly opt-in by the employee via <code className="text-slate-400">sharePayslipWith(runId, verifier)</code>. Revoking an auditor stops access to all newly minted handles (existing FHE ACL entries already granted on immutable historical handles follow Zama ACL semantics).
        </p>
      </section>

      {notice && (
        <div
          className={`flex items-start gap-2 rounded-xl border p-3 text-xs ${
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

      {/* Auditor Role Controls */}
      <section className="grid gap-5 lg:grid-cols-2">
        <div className="rounded-2xl border border-[#1E293B] bg-[#111827] p-5">
          <div className="mb-3 flex items-center justify-between">
            <h3 className="flex items-center gap-2 text-sm font-bold text-white">
              <UserCheck className="h-4 w-4 text-[#9945FF]" />
              Designate / Rotate Compliance Auditor
            </h3>
            {!IS_LIVE_VAULT && (
              <span className="rounded border border-amber-400/30 bg-amber-500/10 px-1.5 py-0.5 font-mono text-[10px] text-amber-200">
                PREVIEW
              </span>
            )}
          </div>
          <p className="mb-3 text-xs text-slate-400">
            Sets the tax/compliance auditor allowed to decrypt aggregate <code className="text-slate-300">_periodSpent</code> (never individual salaries by default).
          </p>
          <div className="mb-3 rounded-lg border border-[#1E293B] bg-[#0B0F1A] px-3 py-2 font-mono text-xs">
            <span className="text-slate-500">Current Auditor: </span>
            <span className="text-[#14F195]">{auditorAddress ? auditorAddress : 'None (revoked)'}</span>
          </div>
          <label className="mb-3 flex cursor-pointer items-center gap-2 text-[11px] text-slate-300">
            <input
              type="checkbox"
              checked={autoShareAggregate}
              onChange={(e) => setAutoShareAggregate(e.target.checked)}
              className="h-3.5 w-3.5 accent-[#14F195]"
            />
            <code>autoShareAggregate</code> — auto-grant auditor access to future aggregate <code>_periodSpent</code> handles
          </label>
          <div className="flex flex-wrap gap-2">
            <input
              type="text"
              value={auditorInput}
              onChange={(e) => setAuditorInput(e.target.value)}
              placeholder="0x… auditor address"
              className="min-w-0 flex-1 rounded-lg border border-[#1E293B] bg-[#0B0F1A] px-3 py-2 font-mono text-xs text-white outline-none focus:border-[#9945FF]"
            />
            <button
              type="button"
              disabled={busy === 'set'}
              onClick={handleSetAuditor}
              className="rounded-lg bg-[#9945FF] px-4 py-2 text-xs font-bold text-white hover:brightness-110 disabled:opacity-50"
            >
              Set Auditor
            </button>
            <button
              type="button"
              disabled={busy === 'revoke'}
              onClick={handleRevokeAuditor}
              className="inline-flex items-center gap-1 rounded-lg border border-rose-500/40 bg-rose-500/10 px-3 py-2 text-xs font-semibold text-rose-200 hover:bg-rose-500/20 disabled:opacity-50"
            >
              <UserX className="h-3.5 w-3.5" />
              Revoke
            </button>
          </div>
        </div>

        <div className="rounded-2xl border border-[#1E293B] bg-[#111827] p-5">
          <h3 className="mb-3 flex items-center gap-2 text-sm font-bold text-white">
            <Lock className="h-4 w-4 text-[#14F195]" />
            Grant Aggregate Period Access
          </h3>
          <p className="mb-3 text-xs text-slate-400">
            Calls <code className="text-slate-300">grantAuditorPeriodAccess(periodId)</code> to invoke <code className="text-slate-300">FHE.allow(_periodSpent[periodId], auditor)</code> for quarterly reporting.
          </p>
          <div className="mb-3 flex flex-wrap items-center gap-1.5 text-[11px] text-slate-400">
            <span>Granted Periods:</span>
            {auditorGrantedPeriods.length === 0 ? (
              <span className="font-mono text-slate-500">none</span>
            ) : (
              auditorGrantedPeriods.map((p) => (
                <span key={p} className="rounded border border-[#14F195]/30 bg-[#14F195]/10 px-2 py-0.5 font-mono text-[#14F195]">
                  Period #{p}
                </span>
              ))
            )}
          </div>
          <div className="flex gap-2">
            <input
              type="number"
              min={1}
              value={periodInput}
              onChange={(e) => setPeriodInput(e.target.value)}
              className="w-28 rounded-lg border border-[#1E293B] bg-[#0B0F1A] px-3 py-2 font-mono text-xs text-white outline-none focus:border-[#14F195]"
            />
            <button
              type="button"
              disabled={busy === 'grant'}
              onClick={handleGrantPeriod}
              className="rounded-lg bg-[#14F195] px-4 py-2 text-xs font-bold text-[#052417] hover:brightness-110 disabled:opacity-50"
            >
              Grant Period Total Access
            </button>
          </div>
        </div>
      </section>
    </div>
  );
}
