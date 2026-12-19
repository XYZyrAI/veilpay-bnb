import { useEffect, useState } from 'react';
import { Radio, ShieldAlert, CheckCircle2, AlertTriangle, Play, Loader2, Globe, Lock } from 'lucide-react';
import type { RoutingReportPayload } from '../types/veilpay';
import { runInBrowserLiveProbe, type BrowserProbeResult } from '../lib/nymTransport';

export function RoutingReportTab() {
  const [report, setReport] = useState<RoutingReportPayload | null>(null);
  const [loadErr, setLoadErr] = useState<string | null>(null);
  const [probeRunning, setProbeRunning] = useState(false);
  const [probeResults, setProbeResults] = useState<BrowserProbeResult[] | null>(null);
  const [probeGuard, setProbeGuard] = useState<{ passed: boolean; note: string } | null>(null);

  useEffect(() => {
    let active = true;
    fetch('/routing-report.json')
      .then((res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        return res.json() as Promise<RoutingReportPayload>;
      })
      .then((data) => {
        if (active) setReport(data);
      })
      .catch((err) => {
        if (active) setLoadErr((err as Error).message);
      });
    return () => {
      active = false;
    };
  }, []);

  const handleRunLiveProbe = async () => {
    setProbeRunning(true);
    setProbeResults(null);
    setProbeGuard(null);
    try {
      const out = await runInBrowserLiveProbe();
      setProbeResults(out.results);
      setProbeGuard({ passed: out.strictGuardPassed, note: out.strictGuardNote });
    } finally {
      setProbeRunning(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Top KPI summary from public/routing-report.json */}
      <section className="rounded-2xl border border-[#1E293B] bg-[#0F172A] p-5">
        <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="flex items-center gap-2 text-base font-bold text-white">
              <Radio className="h-5 w-5 text-[#14F195]" />
              Nym Mixnet Routing Report &amp; Live Browser Probe
            </h2>
            <p className="mt-1 text-xs text-slate-400">
              Verified measurements from <code className="text-slate-300">scripts/nym-routing-report.mjs</code> (<code className="text-slate-300">@nymproject/mix-fetch@3.1.2</code>). Clearnet source IP is redacted in memory — never logged or stored.
            </p>
          </div>
          <button
            type="button"
            disabled={probeRunning}
            onClick={handleRunLiveProbe}
            className="inline-flex items-center gap-2 rounded-xl bg-[#14F195] px-4 py-2 text-xs font-bold text-[#052417] shadow-[0_0_20px_rgba(20,241,149,0.2)] transition hover:brightness-110 disabled:opacity-60"
          >
            {probeRunning ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Play className="h-3.5 w-3.5" />}
            {probeRunning ? 'Running 3-Hop Browser Probe…' : 'Run Live In-Browser Test'}
          </button>
        </div>

        {loadErr && (
          <div className="rounded-xl border border-amber-400/35 bg-amber-500/10 p-3 text-xs text-amber-200">
            Could not load <code>/routing-report.json</code>: {loadErr}. Run <code>npm.cmd run routing-report</code> inside <code>web/</code>.
          </div>
        )}

        {report && (
          <>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <div className="rounded-xl border border-[#1E293B] bg-[#111827] p-3.5">
                <div className="text-[11px] text-slate-400">Overall Status</div>
                <div className="mt-1 font-mono text-lg font-bold text-[#14F195]">
                  {report.summary.overallStatus}
                </div>
                <div className="mt-1 font-mono text-[10px] text-slate-500">
                  {report.mixFetchPackage} · Node {report.nodeVersion}
                </div>
              </div>
              <div className="rounded-xl border border-[#1E293B] bg-[#111827] p-3.5">
                <div className="text-[11px] text-slate-400">Flow Coverage</div>
                <div className="mt-1 font-mono text-lg font-bold text-white">
                  {report.summary.nymOk}/{report.summary.totalFlows} Mixnet
                </div>
                <div className="mt-1 font-mono text-[10px] text-slate-500">
                  Clearnet baseline: {report.summary.clearnetOk}/{report.summary.totalFlows}
                </div>
              </div>
              <div className="rounded-xl border border-[#1E293B] bg-[#111827] p-3.5">
                <div className="text-[11px] text-slate-400">Source IP Masked</div>
                <div className={`mt-1 font-mono text-lg font-bold ${report.summary.ipChangedVerified ? 'text-[#14F195]' : 'text-amber-300'}`}>
                  {report.summary.ipChangedVerified ? 'VERIFIED (true)' : 'UNVERIFIED'}
                </div>
                <div className="mt-1 font-mono text-[10px] text-slate-500">
                  Clearnet IP redacted · Exit IPR shown
                </div>
              </div>
              <div className="rounded-xl border border-[#1E293B] bg-[#111827] p-3.5">
                <div className="text-[11px] text-slate-400">Fail-Closed Guard</div>
                <div className={`mt-1 font-mono text-lg font-bold ${report.summary.failClosedPassed ? 'text-[#14F195]' : 'text-rose-300'}`}>
                  {report.summary.failClosedPassed ? 'PASS (0 Leaks)' : 'FAIL'}
                </div>
                <div className="mt-1 font-mono text-[10px] text-slate-500">
                  globalThis.fetch calls on error: 0
                </div>
              </div>
            </div>

            <div className="mt-5 overflow-x-auto">
              <table className="w-full min-w-[760px] text-left text-xs">
                <thead>
                  <tr className="border-b border-[#1E293B] text-[10px] uppercase tracking-wider text-slate-500">
                    <th className="pb-2.5 pr-3">Flow</th>
                    <th className="pb-2.5 pr-3">Clearnet</th>
                    <th className="pb-2.5 pr-3">Nym Mixnet (3-hop)</th>
                    <th className="pb-2.5 pr-3 w-48">Relative Latency</th>
                    <th className="pb-2.5">Overhead</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#1E293B]/60">
                  {report.flows.map((f) => {
                    const maxMs = Math.max(f.clearnet.latencyMs ?? 1, f.nym.latencyMs ?? 1, 1);
                    const cPct = f.clearnet.latencyMs ? Math.max(4, Math.round((f.clearnet.latencyMs / maxMs) * 100)) : 0;
                    const nPct = f.nym.latencyMs ? Math.max(4, Math.round((f.nym.latencyMs / maxMs) * 100)) : 0;
                    return (
                      <tr key={f.id} className="align-middle">
                        <td className="py-3 pr-3">
                          <div className="font-semibold text-white">{f.label}</div>
                          <div className="mt-0.5 truncate max-w-xs font-mono text-[10px] text-slate-500" title={f.target}>
                            {f.target}
                          </div>
                        </td>
                        <td className="py-3 pr-3">
                          <div className={`font-mono font-semibold ${f.clearnet.ok ? 'text-slate-200' : 'text-rose-300'}`}>
                            {f.clearnet.latencyMs !== null ? `${f.clearnet.latencyMs.toLocaleString()} ms` : 'FAIL'}
                          </div>
                          <div className="font-mono text-[10px] text-slate-400">{f.clearnet.summary}</div>
                        </td>
                        <td className="py-3 pr-3">
                          <div className={`font-mono font-semibold ${f.nym.ok ? 'text-[#14F195]' : 'text-rose-300'}`}>
                            {f.nym.latencyMs !== null ? `${f.nym.latencyMs.toLocaleString()} ms` : 'FAIL'}
                          </div>
                          <div className="font-mono text-[10px] text-slate-400">{f.nym.summary}</div>
                        </td>
                        <td className="py-3 pr-3">
                          <div className="space-y-1.5">
                            <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-800">
                              <div className="h-full rounded-full bg-slate-400" style={{ width: `${cPct}%` }} />
                            </div>
                            <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-800">
                              <div className="h-full rounded-full bg-gradient-to-r from-[#14F195] to-[#9945FF]" style={{ width: `${nPct}%` }} />
                            </div>
                          </div>
                        </td>
                        <td className="py-3 font-mono text-[11px] text-[#C89BFF]">
                          {typeof f.overheadMs === 'number' && typeof f.overheadRatio === 'number'
                            ? `+${f.overheadMs.toLocaleString()}ms (${f.overheadRatio}x)`
                            : '—'}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            <div className="mt-4 flex flex-wrap items-start justify-between gap-3 rounded-xl border border-[#14F195]/30 bg-[#14F195]/5 p-3.5 text-xs">
              <div className="flex items-start gap-2.5">
                {report.bypassGuard.failClosed ? (
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#14F195]" />
                ) : (
                  <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-rose-400" />
                )}
                <div>
                  <div className="font-semibold text-white">{report.bypassGuard.testName}</div>
                  <div className="mt-0.5 font-mono text-[11px] text-slate-300">
                    {report.bypassGuard.observedBehavior}
                  </div>
                </div>
              </div>
              <span className="font-mono text-[10px] text-slate-500">
                Measured: {report.generatedAt.replace('T', ' ').slice(0, 19)} UTC
              </span>
            </div>
          </>
        )}
      </section>

      {/* Live Browser Probe Output */}
      {(probeResults || probeRunning) && (
        <section className="rounded-2xl border border-[#9945FF]/35 bg-[#111827] p-5">
          <h3 className="mb-3 flex items-center gap-2 text-sm font-bold text-white">
            <Globe className="h-4 w-4 text-[#9945FF]" />
            Live In-Browser Probe Results (Your Browser → Nym Web Worker)
          </h3>
          {probeRunning && !probeResults && (
            <div className="flex items-center gap-2.5 py-6 text-xs text-slate-300">
              <Loader2 className="h-4 w-4 animate-spin text-[#14F195]" />
              Booting <code>smolmix-wasm</code> Web Worker and querying IP Echo, BSC Testnet <code>eth_blockNumber</code>, and <code>cUSDCMock.symbol()</code>… (first run ~15–35s)
            </div>
          )}
          {probeResults && (
            <div className="space-y-3">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-[#1E293B] text-[10px] uppercase tracking-wider text-slate-500">
                      <th className="pb-2 pr-3">Flow</th>
                      <th className="pb-2 pr-3">Clearnet</th>
                      <th className="pb-2 pr-3">Nym Mixnet</th>
                      <th className="pb-2">Verification Note</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#1E293B]/60">
                    {probeResults.map((r) => (
                      <tr key={r.flow}>
                        <td className="py-2.5 pr-3 font-semibold text-white">{r.flow}</td>
                        <td className="py-2.5 pr-3 font-mono text-[11px] text-slate-300">
                          {r.clearnetMs !== null ? `${r.clearnetMs}ms · ` : ''}
                          {r.clearnetStatus}
                        </td>
                        <td className="py-2.5 pr-3 font-mono text-[11px] text-[#14F195]">
                          {r.nymMs !== null ? `${r.nymMs}ms · ` : ''}
                          {r.nymStatus}
                        </td>
                        <td className="py-2.5 text-[11px] text-slate-400">{r.note}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              {probeGuard && (
                <div
                  className={`flex items-center gap-2 rounded-lg border px-3 py-2 font-mono text-[11px] ${
                    probeGuard.passed
                      ? 'border-[#14F195]/35 bg-[#14F195]/10 text-[#14F195]'
                      : 'border-rose-500/35 bg-rose-500/10 text-rose-200'
                  }`}
                >
                  {probeGuard.passed ? <CheckCircle2 className="h-3.5 w-3.5" /> : <AlertTriangle className="h-3.5 w-3.5" />}
                  {probeGuard.note}
                </div>
              )}
            </div>
          )}
        </section>
      )}

      {/* Clearnet Exception Register */}
      {report && (
        <section className="rounded-2xl border border-[#1E293B] bg-[#111827] p-5">
          <div className="mb-3">
            <h3 className="flex items-center gap-2 text-sm font-bold text-white">
              <Lock className="h-4 w-4 text-[#14F195]" />
              Clearnet Exception Register (Honest Threat Model)
            </h3>
            <p className="mt-0.5 text-xs text-slate-400">
              Every outbound connection outside the 3-hop Nym IPR path is documented explicitly below — zero privacy theater.
            </p>
          </div>
          <div className="grid gap-3 md:grid-cols-2">
            {report.exceptions.map((ex) => (
              <div key={ex.endpoint} className="rounded-xl border border-[#1E293B] bg-[#0F172A] p-4">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold text-white">{ex.endpoint}</span>
                  <span className="shrink-0 rounded border border-slate-600 bg-slate-800 px-2 py-0.5 font-mono text-[10px] text-slate-300">
                    {ex.transport}
                  </span>
                </div>
                <p className="mt-2 text-[11px] leading-relaxed text-slate-400">{ex.reason}</p>
                <p className="mt-1.5 text-[11px] leading-relaxed text-[#A7FBD7]">
                  <strong className="text-[#14F195]">Mitigation:</strong> {ex.mitigation}
                </p>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
