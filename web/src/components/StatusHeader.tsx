import { Shield, Lock, Radio, Wallet, ArrowRightLeft, AlertTriangle, CheckCircle2, Loader2, ExternalLink } from 'lucide-react';
import { BSC_TESTNET_CHAIN_ID, IS_LIVE_VAULT, PUBLIC_LINKS, VEILPAY_VAULT_ADDRESS } from '../config/contracts';
import type { TransportMode } from '../types/veilpay';
import type { NymTunnelSnapshot } from '../lib/nymTransport';
import { shortAddress } from '../lib/format';

interface StatusHeaderProps {
  walletAddress: `0x${string}` | null;
  walletChainId: number | null;
  walletError: string | null;
  onConnectWallet: () => void;
  onSwitchChain: () => void;
  transportMode: TransportMode;
  onChangeTransport: (mode: TransportMode) => void;
  nymSnapshot: NymTunnelSnapshot;
}

const TRANSPORT_OPTIONS: { id: TransportMode; label: string; hint: string }[] = [
  { id: 'clearnet', label: 'Clearnet', hint: 'Direct HTTPS RPC' },
  { id: 'nym', label: 'Nym Mixnet', hint: '3-hop Sphinx tunnel' },
  { id: 'strict-nym', label: 'Strict Guard', hint: 'Fail-closed (no fallback)' },
];

export function StatusHeader({
  walletAddress,
  walletChainId,
  walletError,
  onConnectWallet,
  onSwitchChain,
  transportMode,
  onChangeTransport,
  nymSnapshot,
}: StatusHeaderProps) {
  const wrongChain = walletAddress !== null && walletChainId !== BSC_TESTNET_CHAIN_ID;

  const statusPill = (() => {
    if (transportMode === 'clearnet') {
      return {
        color: 'text-slate-300 border-slate-700 bg-slate-900/70',
        dot: 'bg-slate-400',
        text: 'Direct Clearnet',
      };
    }
    if (nymSnapshot.status === 'connected') {
      return {
        color: 'text-[#14F195] border-[#14F195]/40 bg-[#14F195]/10',
        dot: 'bg-[#14F195] animate-pulse-mint',
        text: nymSnapshot.tunnelSetupMs ? `Nym Active · ${nymSnapshot.tunnelSetupMs}ms boot` : 'Nym 3-hop Active',
      };
    }
    if (nymSnapshot.status === 'connecting') {
      return {
        color: 'text-amber-300 border-amber-400/40 bg-amber-500/10',
        dot: 'bg-amber-400',
        text: 'Booting Mixnet…',
      };
    }
    if (nymSnapshot.status === 'blocked' || nymSnapshot.status === 'error') {
      return {
        color: 'text-rose-300 border-rose-500/40 bg-rose-500/10',
        dot: 'bg-rose-400',
        text: nymSnapshot.status === 'blocked' ? 'Blocked · Fail-Closed' : 'Mixnet Error · Fail-Closed',
      };
    }
    return {
      color: 'text-[#9945FF] border-[#9945FF]/40 bg-[#9945FF]/10',
      dot: 'bg-[#9945FF]',
      text: transportMode === 'strict-nym' ? 'Strict Guard Armed (Offline)' : 'Mixnet Standby',
    };
  })();

  return (
    <header className="sticky top-0 z-40 border-b border-[#1E293B] bg-[#0B0F1A]/90 backdrop-blur-xl">
      {/* Top utility / privacy telemetry ribbon */}
      <div className="border-b border-[#1E293B]/70 bg-[#0F172A]/80">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-2 px-4 py-1.5 text-[11px] sm:px-6">
          <div className="flex flex-wrap items-center gap-2">
            {IS_LIVE_VAULT ? (
              <span className="inline-flex items-center gap-1.5 rounded-full border border-[#14F195]/40 bg-[#14F195]/10 px-2.5 py-0.5 font-medium text-[#14F195]">
                <CheckCircle2 className="h-3 w-3" />
                Live BSC Testnet ({shortAddress(VEILPAY_VAULT_ADDRESS)})
              </span>
            ) : (
              <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-400/35 bg-amber-500/10 px-2.5 py-0.5 font-medium text-amber-200">
                <AlertTriangle className="h-3 w-3" />
                Interactive Audit Preview · Live token reads active (deploy VeilPayVault for writes)
              </span>
            )}
            <span className="hidden items-center gap-1 text-slate-400 md:inline-flex">
              <Lock className="h-3 w-3 text-[#9945FF]" />
              Zama FHE (<code className="text-slate-300">@zama-fhe/sdk</code>) + ERC-7984
            </span>
          </div>

          <div className="flex items-center gap-3">
            <span className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 font-mono text-[10px] ${statusPill.color}`}>
              {nymSnapshot.status === 'connecting' ? (
                <Loader2 className="h-3 w-3 animate-spin" />
              ) : (
                <span className={`h-1.5 w-1.5 rounded-full ${statusPill.dot}`} />
              )}
              {statusPill.text}
            </span>
            <a
              href={PUBLIC_LINKS.github}
              target="_blank"
              rel="noreferrer"
              className="hidden items-center gap-1 text-slate-400 transition hover:text-[#14F195] sm:inline-flex"
            >
              GitHub <ExternalLink className="h-3 w-3" />
            </a>
            <a
              href={PUBLIC_LINKS.xPost}
              target="_blank"
              rel="noreferrer"
              className="hidden items-center gap-1 text-slate-400 transition hover:text-[#14F195] sm:inline-flex"
            >
              @XYZyrA0 <ExternalLink className="h-3 w-3" />
            </a>
          </div>
        </div>
      </div>

      {/* Main brand + Nym toggle + wallet row */}
      <div className="mx-auto flex max-w-7xl flex-col gap-3 px-4 py-3 sm:flex-row sm:items-center sm:justify-between sm:px-6">
        <div className="flex items-center gap-3">
          <div className="relative flex h-10 w-10 items-center justify-center rounded-xl border border-[#14F195]/30 bg-gradient-to-br from-[#14F195]/15 to-[#9945FF]/20 shadow-[0_0_24px_rgba(20,241,149,0.12)]">
            <Shield className="h-5 w-5 text-[#14F195]" />
            <img
              src="/xyzyrai-avatar.png"
              alt="XYZyrAI"
              className="absolute -bottom-1 -right-1 h-4 w-4 rounded-full border border-[#0B0F1A] object-cover"
            />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-lg font-bold tracking-tight text-white">VeilPay</h1>
              <span className="rounded border border-[#9945FF]/35 bg-[#9945FF]/15 px-1.5 py-0.5 font-mono text-[10px] font-semibold uppercase tracking-wider text-[#C89BFF]">
                XYZyrAI
              </span>
              <span className="hidden rounded border border-[#1E293B] bg-[#0F172A] px-1.5 py-0.5 font-mono text-[10px] text-slate-400 sm:inline">
                BSC Testnet · 97
              </span>
            </div>
            <p className="text-xs text-slate-400">
              Encrypted on-chain. Anonymous over the wire.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {/* Nym Mixnet Transport Segmented Toggle */}
          <div
            className="inline-flex items-center rounded-xl border border-[#1E293B] bg-[#0F172A] p-1"
            role="group"
            aria-label="RPC Network Transport"
          >
            <span className="hidden items-center gap-1 px-2 text-[10px] font-semibold uppercase tracking-wider text-slate-500 lg:inline-flex">
              <Radio className="h-3 w-3 text-[#14F195]" /> RPC
            </span>
            {TRANSPORT_OPTIONS.map((opt) => {
              const active = transportMode === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => onChangeTransport(opt.id)}
                  title={opt.hint}
                  className={`rounded-lg px-2.5 py-1.5 text-xs font-medium transition ${
                    active
                      ? opt.id === 'clearnet'
                        ? 'bg-slate-700/80 text-white'
                        : opt.id === 'nym'
                          ? 'bg-[#14F195] text-[#062417] shadow-[0_0_16px_rgba(20,241,149,0.28)]'
                          : 'bg-[#9945FF] text-white shadow-[0_0_16px_rgba(153,69,255,0.3)]'
                      : 'text-slate-400 hover:bg-slate-800/70 hover:text-slate-200'
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>

          {/* Wallet actions */}
          {wrongChain && (
            <button
              type="button"
              onClick={onSwitchChain}
              className="inline-flex items-center gap-1.5 rounded-xl border border-amber-400/40 bg-amber-500/15 px-3 py-2 text-xs font-semibold text-amber-200 transition hover:bg-amber-500/25"
            >
              <ArrowRightLeft className="h-3.5 w-3.5" />
              Switch to BSC 97
            </button>
          )}

          <button
            type="button"
            onClick={onConnectWallet}
            className={`inline-flex items-center gap-2 rounded-xl border px-3.5 py-2 text-xs font-semibold transition ${
              walletAddress
                ? 'border-[#14F195]/35 bg-[#111827] font-mono text-[#14F195] hover:border-[#14F195]/60'
                : 'border-[#14F195]/50 bg-[#14F195]/10 text-[#14F195] hover:bg-[#14F195]/20'
            }`}
          >
            <Wallet className="h-3.5 w-3.5" />
            {walletAddress ? shortAddress(walletAddress) : 'Connect Wallet'}
          </button>
        </div>
      </div>

      {walletError && (
        <div className="border-t border-rose-500/30 bg-rose-500/10 px-4 py-1.5 text-center text-xs text-rose-200">
          {walletError}
        </div>
      )}
    </header>
  );
}
