<div align="center">

# VeilPay

**Encrypted on-chain with Zama FHE. Anonymous over the wire with Nym Mixnet.**

Confidential batch payroll, branchless encrypted treasury budget caps, vendor milestone escrow, and selective auditor disclosure on **BNB Smart Chain Testnet (`chainId: 97`)**.

[![Network: BSC Testnet 97](https://img.shields.io/badge/Network-BSC%20Testnet%20(97)-F0B90B?style=flat-square)](https://testnet.bscscan.com/)
[![Encryption: Zama FHEVM](https://img.shields.io/badge/Onchain%20Privacy-Zama%20FHEVM%20%2B%20ERC--7984-9945FF?style=flat-square)](https://docs.zama.org/)
[![Transport: Nym Mixnet](https://img.shields.io/badge/Network%20Privacy-Nym%20mix--fetch%203--Hop-14F195?style=flat-square)](https://nym.com/docs/developers/mix-fetch)
[![License: MIT](https://img.shields.io/badge/License-MIT-0B0F1A?style=flat-square)](./LICENSE)
[![Built by XYZyrAI](https://img.shields.io/badge/Builder-XYZyrAI-14F195?style=flat-square)](https://github.com/XYZyrAI)

**HackQuest BNB Privacy Hackathon** · Primary Track: **Zama — Confidential Onchain Finance (`10,000 cUSDT`)** · Network Privacy Layer: **Nym Mixnet**

[Live Web Demo](https://veilpay-bnb-xi.vercel.app) · [3-Min Video Pitch `[TO BE FILLED AFTER UPLOAD]`] · [X Intro Post](https://x.com/XYZyrA0/status/2134301126845689885)

</div>

---

## Why VeilPay?

Most "private" crypto payments only solve half the problem:

1. **On-chain exposure:** Standard BEP-20 payroll exposes every salary, bonus, vendor contract, and remaining runway permanently on BscScan. Even simple `if (salary > budget) revert()` checks leak budget ceilings via revert behavior.
2. **Network-layer exposure:** Even when amounts are encrypted on-chain, standard browser JSON-RPC calls expose the treasurer's and employee's **IP address, ISP, browser timing, and wallet address** directly to RPC and relayer endpoints.

**VeilPay closes both leaks in one unified BNB Chain app:**
- **On-chain confidentiality (Zama FHEVM + ERC-7984):** Treasury balances, period budget caps, batch salaries, employee totals, and vendor escrows remain encrypted as `euint64` ciphertexts on BSC Testnet. Budget-cap enforcement runs **branchlessly** using `FHE.le` + `FHE.select` so an over-cap payment resolves silently to `0` instead of reverting and leaking treasury headroom.
- **Selective disclosure (FHE ACL):** Employees decrypt their own payslips and can selectively call `sharePayslipWith(runId, verifier)` for a landlord or lender. Compliance auditors can decrypt **aggregate period totals** and treasury balance without seeing individual salaries.
- **Network anonymity (Nym Mixnet):** Browser RPC calls and telemetry probes can route through `@nymproject/mix-fetch` (`smolmix-wasm` -> WebSocket entry gateway -> 3-hop Nym mixnet -> IPR exit gateway -> HTTPS destination), with a **Strict Fail-Closed Guard** that throws rather than silently falling back to clearnet.

---

## Architecture

```mermaid
flowchart LR
    U["User Browser (React 19 + Vite + viem)"]
    M["Nym mix-fetch (smolmix-wasm, 3-Hop Sphinx Mixnet)"]
    G["Nym Exit Gateway (IPR -> End-to-End TLS)"]
    RPC["BSC Testnet RPC (chainId 97)"]
    REL["Zama Relayer (relayer.testnet.zama.org)"]
    V["VeilPayVault.sol (FHE Branchless Payroll & Escrow)"]
    T["ERC-7984 cUSDCMock (Confidential Token)"]
    FHE["Zama FHEVM Coprocessor + ACL + KMS"]
    W["Browser Wallet (MetaMask / Rabby / OKX) — Clearnet Exception"]

    U -->|"RPC reads & probes (when Mixnet ON)"| M
    M -->|"3-hop encrypted packets"| G
    G -->|"HTTPS JSON-RPC"| RPC
    G -.->|"HTTPS proof/decrypt (if exit allows)"| REL
    U -.->|"Signed tx broadcast (documented clearnet exception)"| W
    W --> RPC
    RPC --> V
    V -->|"FHE.allowTransient + confidentialTransfer"| T
    V <-->|"euint64 ops, ACL, EIP-712 decrypt"| FHE
    REL <-->|"Input proofs & KMS decryption"| FHE
```

> **Honest Scope Note:** Signed transaction submission (`eth_sendRawTransaction`) uses the user's injected wallet extension's configured RPC unless the user points their wallet RPC at a Nym-routed proxy. See [Nym Routing Summary & Clearnet Exceptions](#nym-routing-summary--clearnet-exceptions) below.

---

## Confidentiality & Decryption Matrix

*(Core Zama judging rubric centerpiece — exact breakdown of what stays public, what stays encrypted, and who holds decryption rights.)*

| Data Field / State | On-Chain Type | Visible on BscScan? | Authorized Decryptors (`FHE.allow`) | Hidden by Nym Mixnet? |
|---|---|---|---|---|
| Treasury vault balance (`_treasuryBalance`) | `euint64` | Ciphertext handle only | `owner` (treasurer), `auditor` (only via `grantAuditorTreasuryAccess()`), `VeilPayVault` (`allowThis`) | Caller IP & query timing |
| Period budget cap (`_budgetCap`) | `euint64` | Ciphertext handle only | `owner`, `auditor` (only via `grantAuditorTreasuryAccess()`), `VeilPayVault` (`allowThis`) | Caller IP & query timing |
| Period aggregate spend (`_periodSpent[periodId]`) | `euint64` | Ciphertext handle only | `owner`, `auditor` (if `autoShareAggregate == true` or `grantAuditorPeriodAccess(periodId)`) | Caller IP & query timing |
| Individual salary payslip (`_runPayslips[runId][recipient]`) | `euint64` | Ciphertext handle only | `owner` (reconciliation), `recipient`, optional single-run verifier via `sharePayslipWith(runId, verifier)`, or explicit `grantAuditorRecipientAccess` — **NOT** other employees, **NOT** default auditor | Recipient IP on read/decrypt |
| Employee last pay (`_employeeLastPay[recipient]`) | `euint64` | Ciphertext handle only | `owner`, `recipient` only | Recipient IP |
| Employee cumulative paid (`_employeeTotalPaid[recipient]`) | `euint64` | Ciphertext handle only | `owner`, `recipient`, optional verifier via `shareTotalPaidWith(verifier)` | Recipient IP |
| Over-cap / underfunded outcome (`actualPay == 0`) | `ebool` / `euint64` | No revert, no branch leak | Same as payslip / escrow (`0` handle decryptable by authorized parties) | Request correlation |
| Vendor milestone escrow (`_escrows[id].amount`) | `euint64` | Ciphertext handle only | `owner`, assigned `vendor`, `VeilPayVault` (`allowThis`) | Caller/vendor IP |
| Total locked escrow (`_escrowTotalLocked`) | `euint64` | Ciphertext handle only | `owner`, `VeilPayVault` (`allowThis`) | Caller IP |
| ERC-7984 token balance (`cUSDCMock`) | `euint64` | Ciphertext handle only | Account holder via EIP-712 KMS user-decryption (+ approved transient contract during tx) | Caller IP |
| Operational metadata (`owner`, `auditor`, `currentPeriod`, `runId`, `escrowId`, timestamps, addresses, `headcount`, `memoRoot`, `milestoneHash`, `deadline`, `status`) | Plaintext | **Yes** (public audit trail) | Public on BSC Testnet (zero plaintext amounts or memos exposed) | RPC observer IP correlation |

> **FHEVM ACL Caveat (Honest Disclosure):** On Zama FHEVM, ACL grants on already-created ciphertext handles are permanent on-chain. Calling `revokeAuditor()` clears the auditor and stops `autoShareAggregate`, preventing decryption of **future** period or treasury handles created after revocation.

---

## Verified BSC Testnet Contract Addresses (Chain ID `97`)

Source: Zama official Foundry reference & HackQuest BNB Privacy Hackathon specs (verified `2026-12-19`).

| Contract | BSC Testnet Address | Role |
|---|---|---|
| **`VeilPayVault`** | [`0x2511Bc07c7A6BC582E0afDd54029BCa8e945007C`](https://testnet.bscscan.com/address/0x2511Bc07c7A6BC582E0afDd54029BCa8e945007C) | Live on BSC Testnet (`97`, block `149399995`, `12,381 B`, **Sourcify `exact_match`**) — confidential payroll, branchless budget caps, escrow & selective disclosure |
| **`cUSDCMock` (ERC-7984 Proxy)** | `0xbD875FBC6048461f703691793049Da082CeF9e78` | Live Zama confidential USDC mock token (`decimals: 6`, `rate: 1`, `confidentialProtocolId: 10001`; Sourcify `exact_match` impl: `0xc2200ccdb8900a7678f0223528536332c2496795`) |
| **`USDCMock` (underlying)** | `0xF468c93b4F9c5Fc72698d0674B7C5c61ceD124DC` | Underlying testnet mock USDC (`wrap`/`unwrap` with `cUSDCMock`) |
| Confidential Token Registry | `0x84c5B9669b1BA109D31096c64AFEF1473Ac4Db43` | Zama confidential token registry |
| `acl` | `0x9Adac873Ae2f737AF011f0778305Cff0B220ac36` | FHEVM Access Control List |
| `fhevmExecutor` | `0x24f6bBCd97E2FE90E43cb9C32B89A9828d8Ece08` | FHEVM coprocessor executor |
| `inputVerifier` | `0xDd378841F0125656b97818d9d371e1027Df4c424` | Encrypted input ZK proof verifier |
| `kmsVerifier` | `0x1F7CAD0c05fDED5F988683AdfDB4F242b310cdcB` | KMS decryption signature verifier |
| `protocolConfig` | `0xC320dd3d4e15D8E4c20dff42fE09Aa936A88b3ED` | FHEVM protocol configuration |
| `decryption` (gateway) | `0x5D8BD78e2ea6bbE41f26dFe9fdaEAa349e077478` | Decryption gateway contract |
| `inputVerification` (gateway) | `0x483b9dE06E4E4C7D35CCf5837A1668487406D955` | Input verification gateway contract |
| **Zama Relayer URL** | `https://relayer.testnet.zama.org` | Off-chain input encryption & EIP-712 decryption relayer |

**Deployment Tx Hash:** [`0x3c0cb92bd05d7c1e7106751a216c34c1aada0cc2cde26328ae91c0e4c6e8bef5`](https://testnet.bscscan.com/tx/0x3c0cb92bd05d7c1e7106751a216c34c1aada0cc2cde26328ae91c0e4c6e8bef5) (block `149399995`, gas `2,930,068`)  
**Source Verification:** Sourcify **`exact_match`** (creation + runtime, match ID `62633567`, job [`5c0c7763-b5ca-4542-9d6f-7eaa38932010`](https://sourcify.dev/server/verify-ui/jobs/5c0c7763-b5ca-4542-9d6f-7eaa38932010)) · BscScan Testnet: [`0x2511Bc07c7A6BC582E0afDd54029BCa8e945007C`](https://testnet.bscscan.com/address/0x2511Bc07c7A6BC582E0afDd54029BCa8e945007C)  
**Live Setup Txs (BSC Testnet `97`):**
- `USDCMock.mint` (`10,000 USDC`): [`0x7d6ff84e8efa485ab455f4dc32bde4c4263464506cbf88cbb95703db1d36dbb3`](https://testnet.bscscan.com/tx/0x7d6ff84e8efa485ab455f4dc32bde4c4263464506cbf88cbb95703db1d36dbb3)
- `USDCMock.approve` (`5,000 USDC`): [`0x96fc13a436d013b6190213b32cfaa77728104f85b122252b18f8cb81c123f59a`](https://testnet.bscscan.com/tx/0x96fc13a436d013b6190213b32cfaa77728104f85b122252b18f8cb81c123f59a)
- `cUSDCMock.wrap` (`5,000 cUSDCMock`): [`0x22da6836803be3de1f3a6e225bc84ac45e29446a52664aa396b36c10d0491c70`](https://testnet.bscscan.com/tx/0x22da6836803be3de1f3a6e225bc84ac45e29446a52664aa396b36c10d0491c70)
- `cUSDCMock.setOperator(VeilPayVault, 2030-01-01)`: [`0xda79e0b264e36b28bdc741df080699f761e93c25acf8d1bbbe5ecf9b07f14391`](https://testnet.bscscan.com/tx/0xda79e0b264e36b28bdc741df080699f761e93c25acf8d1bbbe5ecf9b07f14391)

---

## Alignment to Hackathon Judging Criteria

### Zama Track — Confidential Onchain Finance (`10,000 cUSDT`, Primary Track)

| Judging Criterion | How VeilPay Addresses It |
|---|---|
| **1. Use Case** | Real-world DAO/startup confidential payroll, encrypted period runway caps, vendor milestone escrow, and privacy-preserving proof-of-income (`sharePayslipWith`) on BNB Chain. |
| **2. Confidentiality Design** | Full `euint64`/`ebool` lifecycle using `FHE.fromExternal`, `FHE.add`/`sub`/`le`, branchless `FHE.select` cap checks (zero revert leaks), strict `FHE.allow` / `allowThis` / `allowTransient` ACL, and privacy-preserving events (no plaintext amounts). See [Confidentiality & Decryption Matrix](#confidentiality--decryption-matrix). |
| **3. BSC Testnet Functionality** | Native `ZamaMultiChainConfig` **deployed live on BSC Testnet (`97`)** at [`0x2511Bc07c7A6BC582E0afDd54029BCa8e945007C`](https://testnet.bscscan.com/address/0x2511Bc07c7A6BC582E0afDd54029BCa8e945007C) (**Sourcify `exact_match`**), integrated with live `cUSDCMock` (`0xbD875FBC6048461f703691793049Da082CeF9e78`), wrapped `5,000 cUSDCMock` + `setOperator` executed on-chain. |
| **4. UX** | Dark obsidian fintech UI (`Inter` + `JetBrains Mono`) with 4 focused tabs (`Treasury & Payroll`, `Payslips & Escrow`, `Privacy Matrix & Auditor`, `Nym Routing Report`), one-click BSC Testnet switching, live `cUSDCMock` telemetry, and honest `Live` vs `Interactive Audit Preview` mode badges. |
| **5. Mainnet Readiness** | Foundry + Soldeer (`solc 0.8.27`, `cancun`, `optimizer=800`, `via_ir=false`), two-step ownership, ERC-7984 returned-handle accounting, `12,381 B` runtime (`12,195 B` EIP-170 margin), **`MAX_BATCH_SIZE = 7`** tuned to real Zama HCU depth caps, **17/17 passing `@fhevm/forge` tests (`313.73ms`)**, MIT license, reproducible docs. |

### Nym Network Privacy Integration *(Companion Architectural Layer)*

| Nym Criterion | Weight | VeilPay Implementation |
|---|---|---|
| **Network-flow coverage** | 30% | Lazy-loaded `@nymproject/mix-fetch` transport toggle (`Clearnet` / `Nym Mixnet` / `Strict Fail-Closed Guard`) for BSC Testnet RPC reads, IP echo probes, and relayer reachability checks. |
| **Routing report** | 25% | Reproducible `web/scripts/nym-routing-report.mjs` outputting `web/public/routing-report.json` + `web/NYM_ROUTING_REPORT.md` (with clearnet home IP redacted!). |
| **E2E BNB functionality** | 25% | Real `eth_blockNumber` + `cUSDCMock.symbol()` calls on BSC Testnet (`97`) over Clearnet vs Mixnet, plus live in-browser test panel. |
| **Use of BNB stack** | 20% | Native BSC Testnet (`97`), ERC-7984 `cUSDCMock`, `USDCMock`, `viem`, Zama FHEVM BSC Testnet protocol contracts. |

---

## Nym Routing Summary & Clearnet Exceptions

*Measured live on `2026-12-19T12:38:35.165Z` via `cd web && npm.cmd run routing-report` (`web/scripts/nym-routing-report.mjs`, Node `v26.15.0`, `@nymproject/mix-fetch@3.1.2`). Full artifact: [web/NYM_ROUTING_REPORT.md](./web/NYM_ROUTING_REPORT.md) · JSON: [web/public/routing-report.json](./web/public/routing-report.json).*

- **Overall Status:** **`VERIFIED_LIVE`** · Clearnet **`4/4`** · Nym Mixnet **`4/4`** · `ipChanged: true` · Fail-Closed Bypass Guard **`PASS`**
- **Tunnel Bootstrap:** **`13,981 ms`** (`642` auto-discovered IPR candidates; Finland entry WS → 3-hop Sphinx mixnet → exit IPR `194.29.186.186`)

| Flow Tested | Clearnet | Nym Mixnet (3-Hop) | Overhead |
|---|---|---|---|
| **IP Echo (`api.ipify.org`)** | `959 ms` (`HTTP 200` · `x.x.x.x` IPv4 ISP redacted) | `7,254 ms` (`HTTP 200` · exit `194.29.186.186`, `ipChanged: true`) | `+6,295 ms` (`7.56x`) |
| **BSC Testnet `eth_blockNumber`** (`publicnode`) | `1,001 ms` (`HTTP 200` · `#149,386,481`) | `15,426 ms` (`HTTP 200` · `#149,386,567`) | `+14,425 ms` (`15.41x`) |
| **`cUSDCMock.symbol()` `eth_call`** (warm) | `314 ms` (`HTTP 200` · `"cUSDCMock"`) | **`965 ms`** (`HTTP 200` · `"cUSDCMock"`) | **`+651 ms` (`3.07x`)** |
| **Zama Relayer (`relayer.testnet.zama.org`)** | `1,530 ms` (`HTTP 404`, origin reachable) | `7,330 ms` (`HTTP 404`, origin reachable via IPR) | `+5,800 ms` (`4.79x`) |
| **Strict Fail-Closed Bypass Guard** | N/A | **PASS** (`mixFetch` threw `"tunnel error: tunnel not ready: Shutdown"`, **`0` calls** to `globalThis.fetch`) | No fallback |

**Clearnet Exception Register (Honest Disclosure):**
1. **Browser Wallet Provider (MetaMask / Rabby / OKX):** Signed transactions (`eth_sendRawTransaction`) and EIP-712 prompts use the user wallet's configured RPC. Users can point their wallet's BSC Testnet RPC at a Nym-tunneled proxy or VPN; VeilPay itself never broadcasts raw signed txs over clearnet.
2. **Static Web App Assets & Hosting (Vercel / Google Fonts CDN):** Initial HTML/JS/CSS/WASM delivery occurs before `@nymproject/mix-fetch` initializes its Web Worker tunnel. Self-hostable `vite build` with zero analytics, zero third-party trackers, and `Referrer-Policy: no-referrer`; system fonts degrade cleanly if CDN is blocked.
3. **Nym Entry Gateway WebSocket (`wss://<entry-gateway>`):** By design, clients connect directly to the 1st hop of the 3-hop Sphinx mixnet. The entry gateway observes connection timing/IP—never the destination URL or RPC payload (end-to-end Sphinx + `rustls` TLS to the IPR exit).
4. **Zama Key Verification Chain Preset (Sepolia `11155111`):** Inside `@zama-fhe/sdk`'s `bscTestnet` preset, cross-chain KMS key verification references `ethereum-sepolia-rpc.publicnode.com` when fetching fresh gateway keys. Route custom relayer/fetch calls through `mixFetch` in Strict mode and cache verified keys locally.
5. **Explicit Clearnet Toggle Mode:** Selecting `Clearnet` intentionally uses direct HTTPS for fast baseline comparison.

---

## Test Verification & Build Metrics

- **Foundry Smart Contract Tests (`forge test -vv`):** **17 passed, 0 failed, 0 skipped** in `313.73ms` (`2.08s` CPU) — covering custody, operator checks, ERC-7984 `transferred`-handle accounting, branchless cap/balance/overflow zero-out, mid-period cap clamp, unauthorized ACL/decrypt reverts, auditor revocation on future handles, employee selective disclosure (`sharePayslipWith` / `shareTotalPaidWith`), escrow create/release/refund/zero-lock, two-step ownership, validation reverts, and max-batch HCU enforcement. Full breakdown: [contracts/CONTRACT_INTERFACE.md](./contracts/CONTRACT_INTERFACE.md).
- **`VeilPayVault` Contract Size & HCU Budget:**
  - Runtime bytecode: **`12,381 B`** (`12,195 B` margin under EIP-170) · Initcode: **`13,850 B`** (`35,302 B` margin under EIP-3860)
  - **`MAX_BATCH_SIZE = 7`** — measured at `n = 7` under production HCU caps: **`7,167,480` tx HCU** (`35.8%` of `20M` cap) / **`4,588,032` depth HCU** (`91.8%` of `5M` cap). *(Refactored from naive `n = 10` which hit `6,298,032` depth HCU via `available = min(treasury, max(0, cap - spent))`.)*
- **Compiled ABI:** `contracts/abi/VeilPayVault.abi.json` (70 entries, UTF-8 no BOM — synced into `web/src/config/VeilPayVault.abi.json`, all 9 `writeContract` calls verified verbatim)
- **Frontend Build (`Vite 8 + React 19 + TS 5.9 + Tailwind v4`):** **`npm.cmd run build` EXIT 0 in `916 ms`**, zero TS errors *(1 benign Rolldown notice for `node:url` in `@fhevm/sdk`'s CJS fallback branch; browser uses `import.meta.url`)*
  - Initial JS: **`644.05 kB`** (`192.13 kB` gzip) · CSS: **`35.80 kB`** (`7.01 kB` gzip) · `index.html`: `1.13 kB`
  - Lazy-loaded Nym Mixnet chunk: `18.45 MB` (`6.53 MB` gzip — fetched only when Mixnet toggled ON; fits Vercel 100 MB & Cloudflare Pages 25 MB limits)
  - Lazy Zama worker/WASM: `encrypt.worker` (`4.87 MB`), `tfhe_bg.wasm.base64` (`1.74 MB`), `kms_lib_bg.wasm.base64` (`314 kB`)
  - Local preview smoke test (`127.0.0.1:4173`): `/` `200` (`COOP: same-origin`, `COEP: credentialless`), `/routing-report.json` `200`, `/xyzyrai-avatar.png` `200`, SPA fallback `200`
- **Live Nym Routing Verification:** **`VERIFIED_LIVE`** — Clearnet `4/4`, Nym Mixnet `4/4`, `ipChanged: true`, warm `cUSDCMock.symbol()` `965 ms`, Fail-Closed Bypass Guard **`PASS`** (`0` clearnet calls)
- **Privacy & Hygiene Audit:** See [submission/SECURITY_PRIVACY_AUDIT.md](./submission/SECURITY_PRIVACY_AUDIT.md)

---

## Reproducible Quickstart

### Prerequisites
- [Foundry](https://getfoundry.sh/) (`forge 1.10.1+`)
- Node.js `22+` (verified locally on `v26.15.0`)
- On Windows PowerShell with `Restricted` ExecutionPolicy, use `npm.cmd` / `npx.cmd`.

### 1. Smart Contracts & FHE Unit Tests
```powershell
cd contracts
forge soldeer install
forge build
forge test -vv
```

### 2. Deploy `VeilPayVault` to BSC Testnet (`97`)
```powershell
cd contracts
# Export a dedicated testnet-only deployer key (never commit it!)
$env:PRIVATE_KEY = "0x..."
forge script script/DeployVeilPay.s.sol:DeployVeilPay --rpc-url https://bsc-testnet-rpc.publicnode.com --broadcast
```
*(Defaults `CUSDC_ADDRESS` to `0xbD875FBC6048461f703691793049Da082CeF9e78` and prints the exact `forge verify-contract` command. Remember: before calling `fundTreasury`, approve the vault on `cUSDCMock` via `setOperator(vaultAddress, until)`.)*

### 3. Frontend Web App
```powershell
cd web
npm.cmd install
# Copy web/.env.example -> web/.env and set deployed VeilPayVault address for Live write mode
# (VITE_VEILPAY_VAULT_ADDRESS, optional VITE_X_POST_URL / VITE_GITHUB_URL; unset = Honest Preview + live BSC Testnet reads)
npm.cmd run dev
```

### 4. Production Build & Nym Routing Report
```powershell
cd web
npx.cmd tsc --noEmit
npm.cmd run build
npm.cmd run routing-report
```

---

## Live vs. Interactive Audit Preview (Honest Labeling)

- **Live BSC Testnet Mode** activates automatically when `VITE_VEILPAY_VAULT_ADDRESS` points to a deployed `VeilPayVault` on chain ID `97`, enabling real wallet-signed transactions and EIP-712 Zama decryption.
- **Interactive Audit Preview Mode** is clearly badged whenever `VITE_VEILPAY_VAULT_ADDRESS` is unset: UI payroll/escrow simulation flows run locally while **read-only RPC telemetry to live `cUSDCMock` and `USDCMock` on BSC Testnet remains real** (and can be routed over Nym Mixnet). Zero fake transaction hashes are displayed.

---

## Known Limitations

- **On-chain metadata visibility:** Addresses, transaction timestamps, batch headcount, and `memoHash` values remain publicly visible on BSC Testnet; VeilPay encrypts *amounts*, *caps*, *totals*, and *escrow values*, not sender/recipient graph topology.
- **Batch size ceiling (`MAX_BATCH_SIZE = 7`):** Sized intentionally to stay under Zama FHEVM's production `5,000,000` HCU transaction depth cap (`4,588,032` measured at `n = 7`); larger teams split payroll across multiple runs.
- **ACL revocation applies prospectively:** Calling `revokeAuditor()` blocks decryption of *future* handles only; previously granted on-chain ciphertext handles remain decryptable under FHEVM semantics.
- **Testnet only:** Targets BSC Testnet (`chainId 97`) and mock ERC-7984 `cUSDCMock` until Zama FHEVM launches on BNB Chain Mainnet (`56`).
- **Browser mixnet cold start & latency:** `smolmix-wasm` adds connection setup time and higher latency per RPC request than direct clearnet HTTPS; lazy-loading keeps initial page load fast.
- **Single-track HackQuest form limit:** HackQuest accepts one `Custom Track` selection per entry (`Zama`). See [submission/HACKQUEST_SUBMISSION_FIELDS.md](./submission/HACKQUEST_SUBMISSION_FIELDS.md).
- **No external security audit:** Built for the HackQuest BNB Privacy Hackathon; obtain an independent smart contract audit before mainnet custody of real funds.

---

## Prior Work & Open-Source Attribution

- **Zama** — [`zama-ai/fhevm-foundry-template`](https://github.com/zama-ai/fhevm-foundry-template), `@fhevm/solidity`, `@fhevm/forge`, `@encrypted-types`, `@zama-fhe/sdk` (`3.9.2`, replacing deprecated `@zama-fhe/relayer-sdk`) (FHEVM coprocessor, ACL, and KMS protocol on BSC Testnet).
- **OpenZeppelin** — ERC-7984 confidential token standard conventions.
- **Nym Technologies** — [`@nymproject/mix-fetch`](https://nym.com/docs/developers/mix-fetch) (`smolmix-wasm`, 3-hop Sphinx mixnet transport).
- **Ecosystem libraries** — React 19, Vite 8, TypeScript 5.9, Tailwind CSS v4, `viem` (`2.58.14`), `lucide-react`, Foundry (`forge-std`).
- **Builder** — Built fresh for the HackQuest BNB Privacy Hackathon (`2026-12-19` – `2027-01-15`) by **[XYZyrAI](https://github.com/XYZyrAI)** (`@XYZyrA0` on X · `@XYZyrAI` on YouTube).

---

## Repository Structure

```text
hackquest-bnb-privacy/
├── contracts/          # Foundry project: VeilPayVault.sol, IERC7984Minimal.sol, tests, deploy script
├── web/                # Vite + React 19 + TS app, Nym mix-fetch transport, routing report script
├── submission/         # HackQuest form fields, X post/thread, 3m video script, [YOU] checklist, audit
├── research/           # Official hackathon & sponsor specification notes
├── LICENSE             # MIT License (2026 XYZyrAI)
└── README.md           # Project overview, Confidentiality Matrix, Quickstart
```
