# VeilPay — Nym Mixnet Routing Report

> Generated: `2026-12-19T12:38:35.165Z` | Runner: Node `v26.15.0` | Package: `@nymproject/mix-fetch@3.1.2`
> Overall Status: **VERIFIED_LIVE** | Clearnet OK: **4/4** | Nym Mixnet OK: **4/4** | IP Changed: **YES** | Fail-Closed Guard: **PASS**

> **Privacy Guardrail:** Clearnet source IP is redacted in memory immediately after comparing against the Nym exit IPR IP — no personal/home IP is logged or committed.

## 1. Flow-by-Flow Latency & Routing Comparison

| Flow | Target | Clearnet | Nym Mixnet (3-hop) | Overhead |
|---|---|---|---|---|
| **IP Echo Check** | `https://api.ipify.org?format=json` | 959ms (HTTP 200 · x.x.x.x (IPv4 ISP redacted)) | 7254ms (HTTP 200 · exit 194.29.186.186) | +6295ms (7.56x) |
| **BSC Testnet eth_blockNumber** | `https://bsc-testnet-rpc.publicnode.com` | 1001ms (HTTP 200 · block #149,386,481) | 15426ms (HTTP 200 · block #149,386,567) | +14425ms (15.41x) |
| **cUSDCMock.symbol() eth_call** | `https://bsc-testnet-rpc.publicnode.com -> 0xbD875FBC6048461f703691793049Da082CeF9e78` | 314ms (HTTP 200 · symbol() = "cUSDCMock") | 965ms (HTTP 200 · symbol() = "cUSDCMock") | +651ms (3.07x) |
| **Zama Relayer Origin** | `https://relayer.testnet.zama.org` | 1530ms (HTTP 404 (origin reachable)) | 7330ms (HTTP 404 (origin reachable via IPR)) | +5800ms (4.79x) |

## 2. Bypass Detection & Fail-Closed Guard

- **Test:** Disconnected Mixnet Tunnel — Fail-Closed Assertion
- **Fail-Closed:** `true`
- **Clearnet Fallback Occurred:** `false`
- **Observed:** PASSED: mixFetch threw "tunnel error: tunnel not ready: Shutdown" with zero calls to globalThis.fetch.

## 3. Clearnet Exception Register

| Endpoint / Component | Transport | Why | Mitigation |
|---|---|---|---|
| Browser Wallet Provider (MetaMask / Rabby / OKX) | **Wallet Provider** | Signed transactions (`eth_sendRawTransaction`) and wallet EIP-712 signatures are broadcast by the user wallet extension using the wallet configured RPC. | Users can point their wallet custom BSC Testnet RPC to a self-hosted Nym-tunneled proxy or VPN; VeilPay itself never broadcasts raw signed txs over clearnet. |
| Static Web App Assets & Hosting (Vercel / Fonts CDN) | **Clearnet** | Initial HTML/JS/CSS/WASM bundle delivery happens before @nymproject/mix-fetch initializes its Web Worker tunnel in the browser. Google Fonts stylesheet is fetched by CSS if reachable. | Self-hostable static build (`vite build`); zero analytics, zero third-party trackers, `Referrer-Policy: no-referrer`. System fonts degrade cleanly if CDN is blocked. |
| Nym Entry Gateway WebSocket (wss://<entry-gateway>) | **Clearnet** | By design, the client connects directly to the 1st hop (entry gateway) of the 3-hop Sphinx mixnet. The entry gateway sees connection timing/IP, NEVER the destination URL or RPC payload. | Encrypted end-to-end inside Sphinx packets + rustls TLS to the destination IPR exit. |
| Zama Key Verification Chain Preset (Sepolia 11155111) | **Clearnet** | Inside `@zama-fhe/sdk` bscTestnet preset, cross-chain KMS key verification references Sepolia RPC `ethereum-sepolia-rpc.publicnode.com` when verifying fresh gateway keys. | Route custom fetch/relayer calls through mixFetch when Strict Nym mode is enabled; cache verified keys locally. |
