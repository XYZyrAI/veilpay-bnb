/**
 * VeilPay — Real Nym Mixnet vs Clearnet Routing Report Generator
 *
 * Uses @nymproject/mix-fetch@3.1.2 (Node.js 22+ smolmix-wasm backend) to measure:
 *   Flow 1: IP Echo (https://api.ipify.org?format=json) — clearnet IP REDACTED, never logged or saved!
 *   Flow 2: BSC Testnet JSON-RPC eth_blockNumber
 *   Flow 3: BSC Testnet eth_call cUSDCMock.symbol() (0xbD875FBC6048461f703691793049Da082CeF9e78)
 *   Flow 4: Zama Relayer reachability (https://relayer.testnet.zama.org)
 *   Bypass Guard: asserts disconnected/strict mix-fetch fails closed with ZERO clearnet fallback.
 *
 * Outputs:
 *   - web/public/routing-report.json
 *   - web/NYM_ROUTING_REPORT.md
 */
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { setupMixTunnel, mixFetch, disconnectMixTunnel } from '@nymproject/mix-fetch';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const webRoot = path.resolve(__dirname, '..');
const jsonOut = path.join(webRoot, 'public', 'routing-report.json');
const mdOut = path.join(webRoot, 'NYM_ROUTING_REPORT.md');

const IP_ECHO_URL = 'https://api.ipify.org?format=json';
const BSC_RPC_PRIMARY = 'https://bsc-testnet-rpc.publicnode.com';
const BSC_RPC_FALLBACK = 'https://data-seed-prebsc-1-s1.binance.org:8545/';
const CUSDC_ADDRESS = '0xbD875FBC6048461f703691793049Da082CeF9e78';
const ZAMA_RELAYER_URL = 'https://relayer.testnet.zama.org';

const REQUEST_TIMEOUT_MS = 45_000;
const TUNNEL_CONNECT_TIMEOUT_MS = 50_000;

function nowMs() {
  return performance.now();
}

function redactIpClass(ip) {
  if (!ip || typeof ip !== 'string') return 'redacted (unknown)';
  return ip.includes(':') ? 'x:x:x:x::/64 (IPv6 ISP redacted)' : 'x.x.x.x (IPv4 ISP redacted)';
}

function decodeAbiString(hex) {
  if (!hex || typeof hex !== 'string' || !hex.startsWith('0x') || hex.length < 130) {
    return hex || 'empty';
  }
  try {
    const clean = hex.slice(2);
    const offsetBytes = parseInt(clean.slice(0, 64), 16);
    const lenPos = offsetBytes * 2;
    const lenBytes = parseInt(clean.slice(lenPos, lenPos + 64), 16);
    const dataHex = clean.slice(lenPos + 64, lenPos + 64 + lenBytes * 2);
    return Buffer.from(dataHex, 'hex').toString('utf8');
  } catch {
    return hex.slice(0, 26) + '...';
  }
}

async function timedFetch(fetchImpl, url, init, timeoutMs = REQUEST_TIMEOUT_MS) {
  const start = nowMs();
  const res = await fetchImpl(url, {
    ...init,
    signal: AbortSignal.timeout(timeoutMs),
  });
  const text = await res.text();
  const latencyMs = Math.round(nowMs() - start);
  return { status: res.status, ok: res.ok, text, latencyMs };
}

function errMessage(err) {
  if (!err) return 'Unknown error';
  if (err instanceof Error) return err.message.slice(0, 280);
  return String(err).slice(0, 280);
}

const exceptions = [
  {
    endpoint: 'Browser Wallet Provider (MetaMask / Rabby / OKX)',
    transport: 'Wallet Provider',
    reason:
      'Signed transactions (`eth_sendRawTransaction`) and wallet EIP-712 signatures are broadcast by the user wallet extension using the wallet configured RPC.',
    mitigation:
      'Users can point their wallet custom BSC Testnet RPC to a self-hosted Nym-tunneled proxy or VPN; VeilPay itself never broadcasts raw signed txs over clearnet.',
  },
  {
    endpoint: 'Static Web App Assets & Hosting (Vercel / Fonts CDN)',
    transport: 'Clearnet',
    reason:
      'Initial HTML/JS/CSS/WASM bundle delivery happens before @nymproject/mix-fetch initializes its Web Worker tunnel in the browser. Google Fonts stylesheet is fetched by CSS if reachable.',
    mitigation:
      'Self-hostable static build (`vite build`); zero analytics, zero third-party trackers, `Referrer-Policy: no-referrer`. System fonts degrade cleanly if CDN is blocked.',
  },
  {
    endpoint: 'Nym Entry Gateway WebSocket (wss://<entry-gateway>)',
    transport: 'Clearnet',
    reason:
      'By design, the client connects directly to the 1st hop (entry gateway) of the 3-hop Sphinx mixnet. The entry gateway sees connection timing/IP, NEVER the destination URL or RPC payload.',
    mitigation:
      'Encrypted end-to-end inside Sphinx packets + rustls TLS to the destination IPR exit.',
  },
  {
    endpoint: 'Zama Key Verification Chain Preset (Sepolia 11155111)',
    transport: 'Clearnet',
    reason:
      'Inside `@zama-fhe/sdk` bscTestnet preset, cross-chain KMS key verification references Sepolia RPC `ethereum-sepolia-rpc.publicnode.com` when verifying fresh gateway keys.',
    mitigation:
      'Route custom fetch/relayer calls through mixFetch when Strict Nym mode is enabled; cache verified keys locally.',
  },
];

async function run() {
  console.log('[VeilPay] Starting real Clearnet vs Nym Mixnet routing report...');
  console.log('[VeilPay] Node:', process.version);

  const flows = [];
  let clearnetRawIpForComparison = null;
  let nymExitIp = null;
  let activeRpc = BSC_RPC_PRIMARY;

  // --- Clearnet pass ---
  // Pick responsive BSC Testnet RPC
  let flow2Clear = { ok: false, latencyMs: null, summary: 'not run' };
  for (const candidate of [BSC_RPC_PRIMARY, BSC_RPC_FALLBACK]) {
    try {
      const r = await timedFetch(
        globalThis.fetch,
        candidate,
        {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'eth_blockNumber', params: [] }),
        },
        15_000,
      );
      if (r.ok) {
        const json = JSON.parse(r.text);
        if (json.result) {
          activeRpc = candidate;
          const blockNum = parseInt(json.result, 16);
          flow2Clear = {
            ok: true,
            latencyMs: r.latencyMs,
            summary: `HTTP ${r.status} · block #${blockNum.toLocaleString()}`,
          };
          break;
        }
      }
      flow2Clear = {
        ok: false,
        latencyMs: r.latencyMs,
        summary: `HTTP ${r.status}`,
        error: r.text.slice(0, 180),
      };
    } catch (e) {
      flow2Clear = { ok: false, latencyMs: null, summary: 'request failed', error: errMessage(e) };
    }
  }
  console.log('[Clearnet] Flow 2 (eth_blockNumber):', flow2Clear.summary, `${flow2Clear.latencyMs}ms`);

  // Flow 1 Clearnet: IP Echo (never log or write clearnet IP!)
  let flow1Clear = { ok: false, latencyMs: null, summary: 'not run' };
  try {
    const r = await timedFetch(globalThis.fetch, IP_ECHO_URL, { method: 'GET' }, 15_000);
    if (r.ok) {
      const json = JSON.parse(r.text);
      clearnetRawIpForComparison = json.ip || null;
      flow1Clear = {
        ok: true,
        latencyMs: r.latencyMs,
        summary: `HTTP ${r.status} · ${redactIpClass(clearnetRawIpForComparison)}`,
        redactedIp: redactIpClass(clearnetRawIpForComparison),
      };
    } else {
      flow1Clear = { ok: false, latencyMs: r.latencyMs, summary: `HTTP ${r.status}`, error: r.text.slice(0, 140) };
    }
  } catch (e) {
    flow1Clear = { ok: false, latencyMs: null, summary: 'request failed', error: errMessage(e) };
  }
  console.log('[Clearnet] Flow 1 (IP echo):', flow1Clear.summary, `${flow1Clear.latencyMs}ms`);

  // Flow 3 Clearnet: cUSDCMock.symbol()
  let flow3Clear = { ok: false, latencyMs: null, summary: 'not run' };
  try {
    const r = await timedFetch(
      globalThis.fetch,
      activeRpc,
      {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          jsonrpc: '2.0',
          id: 2,
          method: 'eth_call',
          params: [{ to: CUSDC_ADDRESS, data: '0x95d89b41' }, 'latest'],
        }),
      },
      15_000,
    );
    if (r.ok) {
      const json = JSON.parse(r.text);
      const decoded = json.result ? decodeAbiString(json.result) : 'error';
      flow3Clear = {
        ok: Boolean(json.result),
        latencyMs: r.latencyMs,
        summary: json.result ? `HTTP ${r.status} · symbol() = "${decoded}"` : `RPC error: ${JSON.stringify(json.error)}`,
      };
    } else {
      flow3Clear = { ok: false, latencyMs: r.latencyMs, summary: `HTTP ${r.status}`, error: r.text.slice(0, 140) };
    }
  } catch (e) {
    flow3Clear = { ok: false, latencyMs: null, summary: 'request failed', error: errMessage(e) };
  }
  console.log('[Clearnet] Flow 3 (cUSDCMock.symbol):', flow3Clear.summary, `${flow3Clear.latencyMs}ms`);

  // Flow 4 Clearnet: Zama Relayer reachability
  let flow4Clear = { ok: false, latencyMs: null, summary: 'not run' };
  try {
    const r = await timedFetch(globalThis.fetch, ZAMA_RELAYER_URL, { method: 'GET' }, 15_000);
    // Any HTTP response proves TLS reachability to the relayer origin (even 404/403 root path)
    flow4Clear = {
      ok: r.status >= 200 && r.status < 500,
      latencyMs: r.latencyMs,
      summary: `HTTP ${r.status} (origin reachable)`,
    };
  } catch (e) {
    flow4Clear = { ok: false, latencyMs: null, summary: 'request failed', error: errMessage(e) };
  }
  console.log('[Clearnet] Flow 4 (Zama Relayer):', flow4Clear.summary, `${flow4Clear.latencyMs}ms`);

  // --- Nym Mixnet pass ---
  let tunnelConnected = false;
  let tunnelError = null;
  let tunnelSetupMs = null;

  const setupStart = nowMs();
  try {
    console.log('[Nym] Booting smolmix-wasm 3-hop mixnet tunnel (timeout 50s)...');
    await setupMixTunnel({
      connectTimeoutMs: TUNNEL_CONNECT_TIMEOUT_MS,
      iprAttemptTimeoutMs: 25_000,
      iprMaxAttempts: 3,
      disableCoverTraffic: true,
      disablePoissonTraffic: true,
      debug: false,
    });
    tunnelConnected = true;
    tunnelSetupMs = Math.round(nowMs() - setupStart);
    console.log(`[Nym] Tunnel READY in ${tunnelSetupMs}ms`);
  } catch (e) {
    tunnelSetupMs = Math.round(nowMs() - setupStart);
    tunnelError = errMessage(e);
    console.log(`[Nym] Tunnel FAILED after ${tunnelSetupMs}ms:`, tunnelError);
  }

  let flow1Nym = { ok: false, latencyMs: null, summary: 'tunnel unavailable', error: tunnelError || undefined };
  let flow2Nym = { ok: false, latencyMs: null, summary: 'tunnel unavailable', error: tunnelError || undefined };
  let flow3Nym = { ok: false, latencyMs: null, summary: 'tunnel unavailable', error: tunnelError || undefined };
  let flow4Nym = { ok: false, latencyMs: null, summary: 'tunnel unavailable', error: tunnelError || undefined };

  if (tunnelConnected) {
    // Flow 1 Nym: IP Echo
    try {
      const r = await timedFetch(mixFetch, IP_ECHO_URL, { method: 'GET' }, REQUEST_TIMEOUT_MS);
      if (r.ok) {
        const json = JSON.parse(r.text);
        nymExitIp = json.ip || null;
        flow1Nym = {
          ok: Boolean(nymExitIp),
          latencyMs: r.latencyMs,
          summary: `HTTP ${r.status} · exit ${nymExitIp || 'unknown'}`,
          exitIp: nymExitIp || undefined,
        };
      } else {
        flow1Nym = { ok: false, latencyMs: r.latencyMs, summary: `HTTP ${r.status}`, error: r.text.slice(0, 140) };
      }
    } catch (e) {
      flow1Nym = { ok: false, latencyMs: null, summary: 'mixFetch failed', error: errMessage(e) };
    }
    console.log('[Nym] Flow 1 (IP echo):', flow1Nym.summary, `${flow1Nym.latencyMs}ms`);

    // Flow 2 Nym: eth_blockNumber
    try {
      const r = await timedFetch(
        mixFetch,
        activeRpc,
        {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'eth_blockNumber', params: [] }),
        },
        REQUEST_TIMEOUT_MS,
      );
      if (r.ok) {
        const json = JSON.parse(r.text);
        if (json.result) {
          const blockNum = parseInt(json.result, 16);
          flow2Nym = {
            ok: true,
            latencyMs: r.latencyMs,
            summary: `HTTP ${r.status} · block #${blockNum.toLocaleString()}`,
          };
        } else {
          flow2Nym = { ok: false, latencyMs: r.latencyMs, summary: `RPC error`, error: JSON.stringify(json.error).slice(0, 160) };
        }
      } else {
        flow2Nym = { ok: false, latencyMs: r.latencyMs, summary: `HTTP ${r.status}`, error: r.text.slice(0, 160) };
      }
    } catch (e) {
      flow2Nym = { ok: false, latencyMs: null, summary: 'mixFetch failed', error: errMessage(e) };
    }
    console.log('[Nym] Flow 2 (eth_blockNumber):', flow2Nym.summary, `${flow2Nym.latencyMs}ms`);

    // Flow 3 Nym: cUSDCMock.symbol()
    try {
      const r = await timedFetch(
        mixFetch,
        activeRpc,
        {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({
            jsonrpc: '2.0',
            id: 2,
            method: 'eth_call',
            params: [{ to: CUSDC_ADDRESS, data: '0x95d89b41' }, 'latest'],
          }),
        },
        REQUEST_TIMEOUT_MS,
      );
      if (r.ok) {
        const json = JSON.parse(r.text);
        const decoded = json.result ? decodeAbiString(json.result) : 'error';
        flow3Nym = {
          ok: Boolean(json.result),
          latencyMs: r.latencyMs,
          summary: json.result ? `HTTP ${r.status} · symbol() = "${decoded}"` : `RPC error: ${JSON.stringify(json.error)}`,
        };
      } else {
        flow3Nym = { ok: false, latencyMs: r.latencyMs, summary: `HTTP ${r.status}`, error: r.text.slice(0, 160) };
      }
    } catch (e) {
      flow3Nym = { ok: false, latencyMs: null, summary: 'mixFetch failed', error: errMessage(e) };
    }
    console.log('[Nym] Flow 3 (cUSDCMock.symbol):', flow3Nym.summary, `${flow3Nym.latencyMs}ms`);

    // Flow 4 Nym: Zama Relayer reachability
    try {
      const r = await timedFetch(mixFetch, ZAMA_RELAYER_URL, { method: 'GET' }, REQUEST_TIMEOUT_MS);
      flow4Nym = {
        ok: r.status >= 200 && r.status < 500,
        latencyMs: r.latencyMs,
        summary: `HTTP ${r.status} (origin reachable via IPR)`,
      };
    } catch (e) {
      flow4Nym = { ok: false, latencyMs: null, summary: 'mixFetch failed', error: errMessage(e) };
    }
    console.log('[Nym] Flow 4 (Zama Relayer):', flow4Nym.summary, `${flow4Nym.latencyMs}ms`);

    // Cleanly tear down tunnel before fail-closed test
    try {
      await disconnectMixTunnel();
      console.log('[Nym] Tunnel disconnected cleanly for bypass guard test.');
    } catch (e) {
      console.log('[Nym] Disconnect warning:', errMessage(e));
    }
  }

  // --- Fail-Closed Bypass Guard Check ---
  // Monkey-patch globalThis.fetch to detect any accidental clearnet fallback
  const originalFetch = globalThis.fetch;
  let clearnetFallbackOccurred = false;
  let bypassObserved = '';
  let failClosed = false;

  globalThis.fetch = async (...args) => {
    clearnetFallbackOccurred = true;
    throw new Error(`CLEARNET_LEAK_DETECTED: ${String(args[0])}`);
  };

  try {
    await mixFetch(IP_ECHO_URL, { method: 'GET', signal: AbortSignal.timeout(8_000) });
    bypassObserved = 'UNEXPECTED: mixFetch resolved while tunnel was disconnected.';
    failClosed = false;
  } catch (e) {
    const msg = errMessage(e);
    if (clearnetFallbackOccurred) {
      bypassObserved = `FAILED: Clearnet fallback triggered (${msg})`;
      failClosed = false;
    } else {
      failClosed = true;
      bypassObserved = `PASSED: mixFetch threw "${msg}" with zero calls to globalThis.fetch.`;
    }
  } finally {
    globalThis.fetch = originalFetch;
  }
  console.log('[Bypass Guard]', bypassObserved);

  // Compare clearnet IP vs Nym exit IP strictly in memory (never write clearnet IP!)
  const ipChanged =
    clearnetRawIpForComparison && nymExitIp
      ? clearnetRawIpForComparison !== nymExitIp
      : null;

  function buildFlow(id, label, target, clearnet, nym, extra = {}) {
    const overheadMs =
      clearnet.latencyMs !== null && nym.latencyMs !== null
        ? nym.latencyMs - clearnet.latencyMs
        : null;
    const overheadRatio =
      clearnet.latencyMs && nym.latencyMs !== null
        ? Number((nym.latencyMs / clearnet.latencyMs).toFixed(2))
        : null;
    return { id, label, target, clearnet, nym, overheadMs, overheadRatio, ...extra };
  }

  flows.push(
    buildFlow('ip-echo', 'IP Echo Check', IP_ECHO_URL, flow1Clear, flow1Nym, { ipChanged }),
    buildFlow('bsc-block', 'BSC Testnet eth_blockNumber', activeRpc, flow2Clear, flow2Nym),
    buildFlow('cusdc-symbol', 'cUSDCMock.symbol() eth_call', `${activeRpc} -> ${CUSDC_ADDRESS}`, flow3Clear, flow3Nym),
    buildFlow('zama-relayer', 'Zama Relayer Origin', ZAMA_RELAYER_URL, flow4Clear, flow4Nym),
  );

  const clearnetOk = flows.filter((f) => f.clearnet.ok).length;
  const nymOk = flows.filter((f) => f.nym.ok).length;
  const ipChangedVerified = ipChanged === true;

  const report = {
    generatedAt: new Date().toISOString(),
    environment: `Windows local test runner (${process.platform}/${process.arch})${tunnelSetupMs !== null ? ` · tunnel setup ${tunnelSetupMs}ms` : ''}`,
    nodeVersion: process.version,
    mixFetchPackage: '@nymproject/mix-fetch@3.1.2',
    privacyNote:
      'Clearnet source IP is intentionally redacted in memory after comparison. Only the boolean ipChanged result and public Nym exit IPR IP are recorded.',
    summary: {
      totalFlows: flows.length,
      clearnetOk,
      nymOk,
      ipChangedVerified,
      failClosedPassed: failClosed,
      overallStatus: nymOk >= 3 && failClosed ? 'VERIFIED_LIVE' : 'PARTIAL_OR_BLOCKED',
    },
    bypassGuard: {
      testName: 'Disconnected Mixnet Tunnel — Fail-Closed Assertion',
      failClosed,
      clearnetFallbackOccurred,
      observedBehavior: bypassObserved,
    },
    flows,
    exceptions,
  };

  await fs.mkdir(path.dirname(jsonOut), { recursive: true });
  await fs.writeFile(jsonOut, JSON.stringify(report, null, 2) + '\n', 'utf8');

  const mdLines = [
    '# VeilPay — Nym Mixnet Routing Report',
    '',
    `> Generated: \`${report.generatedAt}\` | Runner: Node \`${report.nodeVersion}\` | Package: \`${report.mixFetchPackage}\``,
    `> Overall Status: **${report.summary.overallStatus}** | Clearnet OK: **${clearnetOk}/${flows.length}** | Nym Mixnet OK: **${nymOk}/${flows.length}** | IP Changed: **${ipChangedVerified ? 'YES' : String(ipChanged)}** | Fail-Closed Guard: **${failClosed ? 'PASS' : 'FAIL'}**`,
    '',
    '> **Privacy Guardrail:** Clearnet source IP is redacted in memory immediately after comparing against the Nym exit IPR IP — no personal/home IP is logged or committed.',
    '',
    '## 1. Flow-by-Flow Latency & Routing Comparison',
    '',
    '| Flow | Target | Clearnet | Nym Mixnet (3-hop) | Overhead |',
    '|---|---|---|---|---|',
    ...flows.map((f) => {
      const cText = f.clearnet.ok ? `${f.clearnet.latencyMs}ms (${f.clearnet.summary})` : `FAIL: ${f.clearnet.error || f.clearnet.summary}`;
      const nText = f.nym.ok ? `${f.nym.latencyMs}ms (${f.nym.summary})` : `FAIL: ${f.nym.error || f.nym.summary}`;
      const ovText = f.overheadMs !== null ? `+${f.overheadMs}ms (${f.overheadRatio}x)` : 'n/a';
      return `| **${f.label}** | \`${f.target}\` | ${cText} | ${nText} | ${ovText} |`;
    }),
    '',
    '## 2. Bypass Detection & Fail-Closed Guard',
    '',
    `- **Test:** ${report.bypassGuard.testName}`,
    `- **Fail-Closed:** \`${report.bypassGuard.failClosed}\``,
    `- **Clearnet Fallback Occurred:** \`${report.bypassGuard.clearnetFallbackOccurred}\``,
    `- **Observed:** ${report.bypassGuard.observedBehavior}`,
    '',
    '## 3. Clearnet Exception Register',
    '',
    '| Endpoint / Component | Transport | Why | Mitigation |',
    '|---|---|---|---|',
    ...exceptions.map((e) => `| ${e.endpoint} | **${e.transport}** | ${e.reason} | ${e.mitigation} |`),
    '',
  ];
  await fs.writeFile(mdOut, mdLines.join('\n'), 'utf8');

  console.log(`[VeilPay] Saved ${jsonOut}`);
  console.log(`[VeilPay] Saved ${mdOut}`);
  console.log(`[VeilPay] Summary: ${JSON.stringify(report.summary)}`);
  process.exit(0);
}

run().catch(async (err) => {
  console.error('[VeilPay] Fatal script error:', errMessage(err));
  process.exit(1);
});
