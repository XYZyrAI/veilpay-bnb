import type { TransportMode, TransportStatus } from '../types/veilpay';
import { CUSDC_ABI, DEFAULT_BSC_TESTNET_RPC, ZAMA_BSC_TESTNET_ADDRESSES, ZAMA_RELAYER_URL } from '../config/contracts';
import { encodeFunctionData, decodeFunctionResult } from 'viem';
import { redactIpClass } from './format';

type MixFetchModule = typeof import('@nymproject/mix-fetch');

export interface NymTunnelSnapshot {
  status: TransportStatus;
  activeLabel: string;
  lastError: string | null;
  lastConnectedAt: string | null;
  tunnelSetupMs: number | null;
}

let cachedModule: MixFetchModule | null = null;
let tunnelPromise: Promise<MixFetchModule> | null = null;
let tunnelReady = false;

let snapshot: NymTunnelSnapshot = {
  status: 'idle',
  activeLabel: 'Clearnet HTTPS (direct)',
  lastError: null,
  lastConnectedAt: null,
  tunnelSetupMs: null,
};

const listeners = new Set<(next: NymTunnelSnapshot) => void>();

function emit(patch: Partial<NymTunnelSnapshot>) {
  snapshot = { ...snapshot, ...patch };
  for (const fn of listeners) fn(snapshot);
}

export function subscribeNymStatus(listener: (next: NymTunnelSnapshot) => void): () => void {
  listeners.add(listener);
  listener(snapshot);
  return () => listeners.delete(listener);
}

export function getNymSnapshot(): NymTunnelSnapshot {
  return snapshot;
}

async function loadMixFetchModule(): Promise<MixFetchModule> {
  if (!cachedModule) {
    cachedModule = await import('@nymproject/mix-fetch');
  }
  return cachedModule;
}

export async function ensureNymTunnelReady(): Promise<MixFetchModule> {
  if (tunnelReady && cachedModule) {
    return cachedModule;
  }
  if (tunnelPromise) {
    return tunnelPromise;
  }

  emit({
    status: 'connecting',
    activeLabel: 'Booting smolmix-wasm 3-hop tunnel…',
    lastError: null,
  });

  const started = performance.now();
  tunnelPromise = (async () => {
    try {
      const mod = await loadMixFetchModule();
      await mod.setupMixTunnel({
        connectTimeoutMs: 50_000,
        iprAttemptTimeoutMs: 25_000,
        iprMaxAttempts: 3,
        disableCoverTraffic: true,
        disablePoissonTraffic: true,
        debug: false,
      });
      tunnelReady = true;
      const ms = Math.round(performance.now() - started);
      emit({
        status: 'connected',
        activeLabel: `Nym 3-hop Mixnet (IPR active · ${ms}ms boot)`,
        lastError: null,
        lastConnectedAt: new Date().toISOString(),
        tunnelSetupMs: ms,
      });
      return mod;
    } catch (err) {
      tunnelReady = false;
      tunnelPromise = null;
      const msg = err instanceof Error ? err.message : String(err);
      emit({
        status: 'error',
        activeLabel: 'Nym Mixnet failed (fail-closed)',
        lastError: msg.slice(0, 220),
      });
      throw new Error(`Nym mixnet tunnel failed to connect (fail-closed, no clearnet fallback): ${msg}`);
    }
  })();

  return tunnelPromise;
}

export async function shutdownNymTunnel(): Promise<void> {
  tunnelPromise = null;
  tunnelReady = false;
  if (cachedModule) {
    try {
      await cachedModule.disconnectMixTunnel();
    } catch {
      // Ignore teardown errors on already-closed worker
    }
  }
  emit({
    status: 'idle',
    activeLabel: 'Clearnet HTTPS (direct)',
    lastError: null,
  });
}

/**
 * Returns a fetch implementation bound to the selected transport mode.
 * - `clearnet`: standard browser fetch()
 * - `nym`: routes through @nymproject/mix-fetch (fails closed if tunnel fails — NEVER silent clearnet)
 * - `strict-nym`: refuses to auto-start or silently fall back if tunnel isn't already connected & healthy
 */
export function createTransportFetch(mode: TransportMode): typeof fetch {
  if (mode === 'clearnet') {
    return globalThis.fetch.bind(globalThis);
  }

  return async (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
    if (mode === 'strict-nym' && !tunnelReady) {
      emit({
        status: 'blocked',
        activeLabel: 'Strict Guard blocked outbound request (mixnet offline)',
        lastError: 'Strict Fail-Closed Guard prevented clearnet fallback while mixnet tunnel is disconnected.',
      });
      throw new Error('STRICT_FAIL_CLOSED: Mixnet tunnel is offline. Outbound request blocked — zero clearnet fallback.');
    }

    const mod = await ensureNymTunnelReady();
    // @nymproject/mix-fetch accepts string | URL | Request and returns standard Response
    return mod.mixFetch(input as string | URL | Request, {
      ...init,
      signal: init?.signal ?? AbortSignal.timeout(45_000),
    });
  };
}

export interface BrowserProbeResult {
  flow: string;
  clearnetMs: number | null;
  clearnetStatus: string;
  nymMs: number | null;
  nymStatus: string;
  ipChanged?: boolean | null;
  note: string;
}

export async function runInBrowserLiveProbe(): Promise<{
  results: BrowserProbeResult[];
  strictGuardPassed: boolean;
  strictGuardNote: string;
}> {
  const results: BrowserProbeResult[] = [];
  const rpcUrl = 'https://bsc-testnet-rpc.publicnode.com';
  const fallbackRpc = DEFAULT_BSC_TESTNET_RPC;

  // Pick clearnet IP safely in memory (never displayed or stored!)
  let rawClearIp: string | null = null;
  let exitIp: string | null = null;

  const timed = async (fn: () => Promise<Response>) => {
    const t0 = performance.now();
    const res = await fn();
    const text = await res.text();
    return { ok: res.ok, status: res.status, text, ms: Math.round(performance.now() - t0) };
  };

  // Flow 1: IP Echo Clearnet
  let f1c = { ms: null as number | null, status: 'failed' };
  try {
    const r = await timed(() => fetch('https://api.ipify.org?format=json', { signal: AbortSignal.timeout(12_000) }));
    if (r.ok) {
      rawClearIp = (JSON.parse(r.text) as { ip?: string }).ip || null;
      f1c = { ms: r.ms, status: `HTTP ${r.status} · ${redactIpClass(rawClearIp || '')}` };
    } else {
      f1c = { ms: r.ms, status: `HTTP ${r.status}` };
    }
  } catch (e) {
    f1c = { ms: null, status: `ERR: ${(e as Error).message.slice(0, 60)}` };
  }

  // Flow 2: BSC Testnet eth_blockNumber Clearnet
  let activeRpc = rpcUrl;
  let f2c = { ms: null as number | null, status: 'failed' };
  for (const candidate of [rpcUrl, fallbackRpc]) {
    try {
      const r = await timed(() =>
        fetch(candidate, {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'eth_blockNumber', params: [] }),
          signal: AbortSignal.timeout(12_000),
        }),
      );
      if (r.ok) {
        const j = JSON.parse(r.text) as { result?: string };
        if (j.result) {
          activeRpc = candidate;
          f2c = { ms: r.ms, status: `Block #${parseInt(j.result, 16).toLocaleString()}` };
          break;
        }
      }
      f2c = { ms: r.ms, status: `HTTP ${r.status}` };
    } catch (e) {
      f2c = { ms: null, status: `ERR: ${(e as Error).message.slice(0, 60)}` };
    }
  }

  // Flow 3: cUSDCMock.symbol() Clearnet
  const symbolCallData = encodeFunctionData({ abi: CUSDC_ABI, functionName: 'symbol' });
  let f3c = { ms: null as number | null, status: 'failed' };
  try {
    const r = await timed(() =>
      fetch(activeRpc, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          jsonrpc: '2.0',
          id: 2,
          method: 'eth_call',
          params: [{ to: ZAMA_BSC_TESTNET_ADDRESSES.cUSDCMock, data: symbolCallData }, 'latest'],
        }),
        signal: AbortSignal.timeout(12_000),
      }),
    );
    if (r.ok) {
      const j = JSON.parse(r.text) as { result?: `0x${string}` };
      if (j.result) {
        const sym = decodeFunctionResult({ abi: CUSDC_ABI, functionName: 'symbol', data: j.result });
        f3c = { ms: r.ms, status: `symbol() = "${sym}"` };
      }
    }
  } catch (e) {
    f3c = { ms: null, status: `ERR: ${(e as Error).message.slice(0, 60)}` };
  }

  // Ensure Nym tunnel ready for mixnet leg
  let mod: MixFetchModule | null = null;
  let tunnelErr: string | null = null;
  try {
    mod = await ensureNymTunnelReady();
  } catch (e) {
    tunnelErr = (e as Error).message.slice(0, 140);
  }

  let f1n = { ms: null as number | null, status: tunnelErr ? `ERR: ${tunnelErr}` : 'skipped' };
  let f2n = { ms: null as number | null, status: tunnelErr ? `ERR: ${tunnelErr}` : 'skipped' };
  let f3n = { ms: null as number | null, status: tunnelErr ? `ERR: ${tunnelErr}` : 'skipped' };

  if (mod) {
    try {
      const r = await timed(() =>
        mod!.mixFetch('https://api.ipify.org?format=json', { signal: AbortSignal.timeout(45_000) }),
      );
      if (r.ok) {
        exitIp = (JSON.parse(r.text) as { ip?: string }).ip || null;
        f1n = { ms: r.ms, status: `Exit ${exitIp || 'unknown'}` };
      } else {
        f1n = { ms: r.ms, status: `HTTP ${r.status}` };
      }
    } catch (e) {
      f1n = { ms: null, status: `ERR: ${(e as Error).message.slice(0, 80)}` };
    }

    try {
      const r = await timed(() =>
        mod!.mixFetch(activeRpc, {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'eth_blockNumber', params: [] }),
          signal: AbortSignal.timeout(45_000),
        }),
      );
      if (r.ok) {
        const j = JSON.parse(r.text) as { result?: string };
        f2n = {
          ms: r.ms,
          status: j.result ? `Block #${parseInt(j.result, 16).toLocaleString()}` : 'RPC err',
        };
      } else {
        f2n = { ms: r.ms, status: `HTTP ${r.status}` };
      }
    } catch (e) {
      f2n = { ms: null, status: `ERR: ${(e as Error).message.slice(0, 80)}` };
    }

    try {
      const r = await timed(() =>
        mod!.mixFetch(activeRpc, {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({
            jsonrpc: '2.0',
            id: 2,
            method: 'eth_call',
            params: [{ to: ZAMA_BSC_TESTNET_ADDRESSES.cUSDCMock, data: symbolCallData }, 'latest'],
          }),
          signal: AbortSignal.timeout(45_000),
        }),
      );
      if (r.ok) {
        const j = JSON.parse(r.text) as { result?: `0x${string}` };
        if (j.result) {
          const sym = decodeFunctionResult({ abi: CUSDC_ABI, functionName: 'symbol', data: j.result });
          f3n = { ms: r.ms, status: `symbol() = "${sym}"` };
        }
      } else {
        f3n = { ms: r.ms, status: `HTTP ${r.status}` };
      }
    } catch (e) {
      f3n = { ms: null, status: `ERR: ${(e as Error).message.slice(0, 80)}` };
    }
  }

  const ipChanged = rawClearIp && exitIp ? rawClearIp !== exitIp : null;

  results.push(
    {
      flow: 'IP Echo (api.ipify.org)',
      clearnetMs: f1c.ms,
      clearnetStatus: f1c.status,
      nymMs: f1n.ms,
      nymStatus: f1n.status,
      ipChanged,
      note:
        ipChanged === true
          ? 'Source IP masked by Nym exit IPR (clearnet IP redacted in memory).'
          : ipChanged === false
            ? 'WARNING: Exit IP matched clearnet IP.'
            : 'Requires both clearnet and mixnet echo to succeed.',
    },
    {
      flow: 'BSC Testnet eth_blockNumber',
      clearnetMs: f2c.ms,
      clearnetStatus: f2c.status,
      nymMs: f2n.ms,
      nymStatus: f2n.status,
      note: `JSON-RPC to ${activeRpc}`,
    },
    {
      flow: 'cUSDCMock.symbol() eth_call',
      clearnetMs: f3c.ms,
      clearnetStatus: f3c.status,
      nymMs: f3n.ms,
      nymStatus: f3n.status,
      note: `Live ERC-7984 proxy ${ZAMA_BSC_TESTNET_ADDRESSES.cUSDCMock}`,
    },
  );

  // Strict Fail-Closed Check using temporary disconnected guard simulation
  let strictGuardPassed = false;
  let strictGuardNote = '';
  const wasReady = tunnelReady;
  try {
    tunnelReady = false;
    const strictFetch = createTransportFetch('strict-nym');
    await strictFetch(ZAMA_RELAYER_URL, { method: 'GET' });
    strictGuardNote = 'UNEXPECTED: Strict guard allowed outbound fetch while offline.';
  } catch (e) {
    strictGuardPassed = (e as Error).message.includes('STRICT_FAIL_CLOSED');
    strictGuardNote = strictGuardPassed
      ? 'PASSED: Strict Fail-Closed Guard threw STRICT_FAIL_CLOSED with zero clearnet fallback.'
      : `Unexpected error: ${(e as Error).message}`;
  } finally {
    tunnelReady = wasReady;
  }

  return { results, strictGuardPassed, strictGuardNote };
}
