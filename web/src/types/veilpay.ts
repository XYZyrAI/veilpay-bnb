export type TabId = 'treasury' | 'payslips' | 'privacy' | 'routing';

export type TransportMode = 'clearnet' | 'nym' | 'strict-nym';

export type TransportStatus =
  | 'idle'
  | 'connecting'
  | 'connected'
  | 'blocked'
  | 'error';

export interface LiveTokenTelemetry {
  blockNumber: bigint | null;
  cUsdcName: string;
  cUsdcSymbol: string;
  cUsdcDecimals: number;
  cUsdcRate: bigint | null;
  protocolId: bigint | null;
  inferredTotalSupply: bigint | null;
  paused: boolean | null;
  totalSupplyHandle: `0x${string}` | null;
  usdcSymbol: string;
  usdcDecimals: number;
  usdcTotalSupply: bigint | null;
  walletUsdcBalance: bigint | null;
  walletUsdcAllowance: bigint | null;
  walletCUsdcHandle: `0x${string}` | null;
  isVaultOperator: boolean | null;
  fetchedVia: TransportMode;
  latencyMs: number;
  fetchedAt: string;
  error: string | null;
}

export interface PayrollDraftRow {
  id: string;
  recipient: string;
  amount: string; // human USDC units (6 decimals)
  memoTag: string;
}

export interface PreviewPayrollRun {
  runId: number;
  periodId: number;
  timestamp: number;
  headcount: number;
  memoRoot: `0x${string}`;
  txHashNote: string;
  items: {
    recipient: `0x${string}`;
    memoTag: string;
    plaintextPreviewAmount: number; // local-only preview, never transmitted on-chain
    withinCap: boolean;
    ciphertextHandle: `0x${string}`;
    sharedWith: string[];
  }[];
  isSimulation: boolean;
}

export interface PreviewEscrowItem {
  id: number;
  vendor: `0x${string}`;
  milestoneLabel: string;
  milestoneHash: `0x${string}`;
  deadline: number;
  ciphertextHandle: `0x${string}`;
  plaintextPreviewAmount: number; // local-only preview
  status: 'Active' | 'Released' | 'Refunded';
  isSimulation: boolean;
}

export interface RoutingFlowResult {
  id: string;
  label: string;
  target: string;
  clearnet: {
    ok: boolean;
    latencyMs: number | null;
    summary: string;
    error?: string;
    redactedIp?: string;
  };
  nym: {
    ok: boolean;
    latencyMs: number | null;
    summary: string;
    error?: string;
    exitIp?: string;
  };
  ipChanged?: boolean | null;
  overheadMs?: number | null;
  overheadRatio?: number | null;
}

export interface RoutingReportPayload {
  generatedAt: string;
  environment: string;
  nodeVersion: string;
  mixFetchPackage: string;
  privacyNote: string;
  summary: {
    totalFlows: number;
    clearnetOk: number;
    nymOk: number;
    ipChangedVerified: boolean;
    failClosedPassed: boolean;
    overallStatus: 'VERIFIED_LIVE' | 'PARTIAL_OR_BLOCKED';
  };
  bypassGuard: {
    testName: string;
    failClosed: boolean;
    clearnetFallbackOccurred: boolean;
    observedBehavior: string;
  };
  flows: RoutingFlowResult[];
  exceptions: {
    endpoint: string;
    transport: 'Clearnet' | 'Nym Mixnet' | 'Wallet Provider';
    reason: string;
    mitigation: string;
  }[];
}
