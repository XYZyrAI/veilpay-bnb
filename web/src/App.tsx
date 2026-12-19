import { useCallback, useEffect, useState } from 'react';
import { Wallet, FileKey2, ShieldCheck, Radio } from 'lucide-react';
import { StatusHeader } from './components/StatusHeader';
import { TreasuryTab } from './components/TreasuryTab';
import { PayslipsEscrowTab } from './components/PayslipsEscrowTab';
import { PrivacyAuditorTab } from './components/PrivacyAuditorTab';
import { RoutingReportTab } from './components/RoutingReportTab';
import type {
  LiveTokenTelemetry,
  PreviewEscrowItem,
  PreviewPayrollRun,
  TabId,
  TransportMode,
} from './types/veilpay';
import { connectInjectedWallet, fetchLiveTelemetry, switchOrAddBscTestnet } from './lib/chainClient';
import { getNymSnapshot, shutdownNymTunnel, subscribeNymStatus, type NymTunnelSnapshot } from './lib/nymTransport';
import { makeMemoHash, makePreviewHandle } from './lib/format';
import { IS_LIVE_VAULT, ZAMA_BSC_TESTNET_ADDRESSES } from './config/contracts';

const TABS: { id: TabId; label: string; icon: typeof Wallet }[] = [
  { id: 'treasury', label: 'Treasury & Payroll', icon: Wallet },
  { id: 'payslips', label: 'Payslips & Escrow', icon: FileKey2 },
  { id: 'privacy', label: 'Privacy Matrix & Auditor', icon: ShieldCheck },
  { id: 'routing', label: 'Nym Routing Report', icon: Radio },
];

const INITIAL_RUNS: PreviewPayrollRun[] = [
  {
    runId: 1,
    periodId: 1,
    timestamp: Math.floor(Date.now() / 1000) - 3600 * 6,
    headcount: 2,
    memoRoot: makeMemoHash('preview-run-1-seed'),
    txHashNote: 'Preview Simulation — no on-chain transaction broadcast',
    isSimulation: true,
    items: [
      {
        recipient: '0x111111111111111111111111111111111111dEaD',
        memoTag: 'Core Protocol Eng — Seed Run',
        plaintextPreviewAmount: 4200,
        withinCap: true,
        ciphertextHandle: makePreviewHandle('seed:run1:0'),
        sharedWith: [],
      },
      {
        recipient: '0x222222222222222222222222222222222222bEEF',
        memoTag: 'Cryptography Reviewer — Seed Run',
        plaintextPreviewAmount: 1800,
        withinCap: true,
        ciphertextHandle: makePreviewHandle('seed:run1:1'),
        sharedWith: ['0x9999999999999999999999999999999999998888'],
      },
    ],
  },
];

const INITIAL_ESCROWS: PreviewEscrowItem[] = [
  {
    id: 1,
    vendor: '0x4444444444444444444444444444444444445555',
    milestoneLabel: 'Zama ACL Security Review — Milestone 1',
    milestoneHash: makeMemoHash('escrow-seed-1'),
    deadline: Math.floor(Date.now() / 1000) + 14 * 86400,
    ciphertextHandle: makePreviewHandle('seed:escrow1'),
    plaintextPreviewAmount: 2500,
    status: 'Active',
    isSimulation: true,
  },
];

export default function App() {
  const [activeTab, setActiveTab] = useState<TabId>('treasury');
  const [transportMode, setTransportMode] = useState<TransportMode>('clearnet');
  const [nymSnapshot, setNymSnapshot] = useState<NymTunnelSnapshot>(() => getNymSnapshot());

  const [walletAddress, setWalletAddress] = useState<`0x${string}` | null>(null);
  const [walletChainId, setWalletChainId] = useState<number | null>(null);
  const [walletError, setWalletError] = useState<string | null>(null);

  const [telemetry, setTelemetry] = useState<LiveTokenTelemetry | null>(null);
  const [telemetryLoading, setTelemetryLoading] = useState(false);

  // Interactive Audit Preview state (clearly labeled — zero fake tx hashes!)
  const [treasuryBalancePreview, setTreasuryBalancePreview] = useState(25000);
  const [budgetCapPreview, setBudgetCapPreview] = useState(10000);
  const [periodSpentPreview, setPeriodSpentPreview] = useState(0);
  const [runs, setRuns] = useState<PreviewPayrollRun[]>(INITIAL_RUNS);
  const [escrows, setEscrows] = useState<PreviewEscrowItem[]>(INITIAL_ESCROWS);
  const [auditorAddress, setAuditorAddress] = useState('0x5555555555555555555555555555555555556666');
  const [auditorGrantedPeriods, setAuditorGrantedPeriods] = useState<number[]>([1]);

  useEffect(() => subscribeNymStatus(setNymSnapshot), []);

  const refreshTelemetry = useCallback(
    async (modeOverride?: TransportMode, addrOverride?: `0x${string}` | null) => {
      const m = modeOverride ?? transportMode;
      const addr = addrOverride !== undefined ? addrOverride : walletAddress;
      setTelemetryLoading(true);
      try {
        const res = await fetchLiveTelemetry(m, addr);
        setTelemetry(res);
      } finally {
        setTelemetryLoading(false);
      }
    },
    [transportMode, walletAddress],
  );

  // Initial real BSC Testnet read on mount
  useEffect(() => {
    void refreshTelemetry('clearnet', null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Listen for wallet account / chain changes
  useEffect(() => {
    const eth = window.ethereum;
    if (!eth?.on) return;
    const onAccounts = (...args: unknown[]) => {
      const list = args[0] as string[] | undefined;
      const next = list && list.length > 0 ? (list[0] as `0x${string}`) : null;
      setWalletAddress(next);
      void refreshTelemetry(transportMode, next);
    };
    const onChain = (...args: unknown[]) => {
      const hex = args[0] as string | undefined;
      if (hex) setWalletChainId(parseInt(hex, 16));
    };
    eth.on('accountsChanged', onAccounts);
    eth.on('chainChanged', onChain);
    return () => {
      eth.removeListener?.('accountsChanged', onAccounts);
      eth.removeListener?.('chainChanged', onChain);
    };
  }, [refreshTelemetry, transportMode]);

  const handleConnectWallet = async () => {
    setWalletError(null);
    try {
      const { address, chainId } = await connectInjectedWallet();
      setWalletAddress(address);
      setWalletChainId(chainId);
      void refreshTelemetry(transportMode, address);
    } catch (e) {
      setWalletError((e as Error).message);
    }
  };

  const handleSwitchChain = async () => {
    setWalletError(null);
    try {
      await switchOrAddBscTestnet();
      setWalletChainId(97);
    } catch (e) {
      setWalletError((e as Error).message);
    }
  };

  const handleChangeTransport = async (next: TransportMode) => {
    setTransportMode(next);
    if (next === 'clearnet') {
      await shutdownNymTunnel();
      void refreshTelemetry('clearnet', walletAddress);
      return;
    }
    // For `nym`, boot tunnel automatically via read; for `strict-nym`, test fail-closed behavior immediately!
    void refreshTelemetry(next, walletAddress);
  };

  return (
    <div className="flex min-h-screen flex-col text-slate-100">
      <StatusHeader
        walletAddress={walletAddress}
        walletChainId={walletChainId}
        walletError={walletError}
        onConnectWallet={handleConnectWallet}
        onSwitchChain={handleSwitchChain}
        transportMode={transportMode}
        onChangeTransport={handleChangeTransport}
        nymSnapshot={nymSnapshot}
      />

      {/* Tab navigation bar */}
      <nav className="border-b border-[#1E293B] bg-[#0B0F1A]/80">
        <div className="mx-auto flex max-w-7xl gap-1 overflow-x-auto px-4 sm:px-6">
          {TABS.map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`relative inline-flex shrink-0 items-center gap-2 px-4 py-3 text-xs font-semibold transition ${
                  active ? 'text-[#14F195]' : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                <Icon className={`h-4 w-4 ${active ? 'text-[#14F195]' : 'text-slate-500'}`} />
                {tab.label}
                {active && (
                  <span className="absolute bottom-0 left-2 right-2 h-0.5 rounded-full bg-gradient-to-r from-[#14F195] to-[#9945FF]" />
                )}
              </button>
            );
          })}
        </div>
      </nav>

      <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-6 sm:px-6">
        {activeTab === 'treasury' && (
          <TreasuryTab
            telemetry={telemetry}
            telemetryLoading={telemetryLoading}
            onRefreshTelemetry={() => void refreshTelemetry()}
            transportMode={transportMode}
            walletAddress={walletAddress}
            walletChainId={walletChainId}
            budgetCapPreview={budgetCapPreview}
            periodSpentPreview={periodSpentPreview}
            treasuryBalancePreview={treasuryBalancePreview}
            recentRuns={runs}
            onUpdateTreasuryPreview={(patch) => {
              if (patch.budgetCapPreview !== undefined) setBudgetCapPreview(patch.budgetCapPreview);
              if (patch.periodSpentPreview !== undefined) setPeriodSpentPreview(patch.periodSpentPreview);
              if (patch.treasuryBalancePreview !== undefined) setTreasuryBalancePreview(patch.treasuryBalancePreview);
              if (patch.addRun) setRuns((prev) => [patch.addRun!, ...prev]);
            }}
          />
        )}

        {activeTab === 'payslips' && (
          <PayslipsEscrowTab
            transportMode={transportMode}
            walletAddress={walletAddress}
            walletChainId={walletChainId}
            runs={runs}
            onSharePayslip={(runId, itemIndex, verifier) => {
              setRuns((prev) =>
                prev.map((run) =>
                  run.runId !== runId
                    ? run
                    : {
                        ...run,
                        items: run.items.map((item, i) =>
                          i !== itemIndex
                            ? item
                            : {
                                ...item,
                                sharedWith: item.sharedWith.includes(verifier)
                                  ? item.sharedWith
                                  : [...item.sharedWith, verifier],
                              },
                        ),
                      },
                ),
              );
            }}
            escrows={escrows}
            onCreateEscrow={(item) => setEscrows((prev) => [item, ...prev])}
            onUpdateEscrowStatus={(id, status) =>
              setEscrows((prev) => prev.map((e) => (e.id === id ? { ...e, status } : e)))
            }
          />
        )}

        {activeTab === 'privacy' && (
          <PrivacyAuditorTab
            transportMode={transportMode}
            walletAddress={walletAddress}
            walletChainId={walletChainId}
            auditorAddress={auditorAddress}
            auditorGrantedPeriods={auditorGrantedPeriods}
            onUpdateAuditor={(addr, granted) => {
              setAuditorAddress(addr);
              setAuditorGrantedPeriods(granted);
            }}
          />
        )}

        {activeTab === 'routing' && <RoutingReportTab />}
      </main>

      <footer className="border-t border-[#1E293B] bg-[#0F172A]/70 py-4 text-xs text-slate-500">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-2 px-4 sm:px-6">
          <div className="flex items-center gap-2">
            <img src="/xyzyrai-avatar.png" alt="XYZyrAI" className="h-4 w-4 rounded-full" />
            <span>
              <strong className="text-slate-300">VeilPay</strong> · Built by <strong className="text-[#14F195]">XYZyrAI</strong> for HackQuest BNB Privacy Hackathon
            </span>
          </div>
          <div className="font-mono text-[10px]">
            cUSDCMock: {ZAMA_BSC_TESTNET_ADDRESSES.cUSDCMock.slice(0, 10)}… ·{' '}
            {IS_LIVE_VAULT ? 'Live Vault Mode' : 'Audit Preview (Live Token Reads)'}
          </div>
        </div>
      </footer>
    </div>
  );
}
