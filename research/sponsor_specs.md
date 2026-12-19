# HackQuest BNB Privacy Hackathon — Sponsor Specs & Technical Stack Research

**Event URL:** `https://www.hackquest.io/hackathons/BNB-Privacy-Hackathon`
**Research Date:** 2026-12-19
**Status:** Public web research complete. Items marked `[UNVERIFIED]` must be confirmed directly on the live HackQuest track pages and/or from installed npm package types before coding.

---

## 1. Event Overview, Timeline & Submission Rules

- **Dates (per BNB Chain blog / HackQuest search snippets):**
  - **Start / Submissions Open:** December 15, 2026, 12:00 UTC
  - **Submissions Close:** January 15, 2027, 23:59 UTC
  - **Judging Ends:** January 22, 2027 (winners announced shortly after)
- **Format:** Online, hosted on HackQuest with BNB Chain.
- **Total Base Prize Pool:** **$65,000** across **9 partner tracks** (`10k×5 + 5k×2 + 2.5k×2 = $65,000`).
- **Baseline HackQuest Deliverables (all tracks):**
  1. Public **project codebase** (GitHub/GitLab repo link)
  2. Live **app website / demo URL**
  3. **X (Twitter) post** introducing the product
  4. **Video pitch / demo** (~3 min) showing the end-to-end privacy workflow
- **Multi-Track Stacking Rules:** `[UNVERIFIED — confirm exact wording on live HackQuest rules tab]` Web search indicates partner tracks each have separate challenge criteria and judging panels, and multi-track submissions are standard only when each track's specific SDK/protocol is genuinely integrated (not bolted on) and documented. Confirm whether HackQuest allows tagging multiple tracks on one submission or requires separate track submissions/forms.

### All 9 Partner Tracks & Prize Pools

| # | Sponsor / Track | Theme / Focus | Prize Pool | Key Tech / Network Requirement |
|---|---|---|---|---|
| 1 | **Zama** | *Confidential Onchain Finance* | **$10,000** (`cUSDT` `[UNVERIFIED payout asset format]`) | FHE via Zama Protocol on **BNB Smart Chain Testnet (chain 97)** |
| 2 | **NEAR Intents** | *Confidential Intents* | **$10,000** | NEAR Confidential Intents (private shard / TEE / 1Click API) for confidential AI agents, DeFi, or payments |
| 3 | **Nym** | *Network Privacy for Wallets, Apps and Agents* | **$10,000** | Route BNB Chain wallet, dApp, or agent network traffic through the **Nym mixnet** (no clearnet fallback) |
| 4 | **Shielded Labs × NoirWallet** | *Bringing ZEC to BNB Chain* | **$10,000** | Practical ZEC flow on BNB Chain (payments, swaps, lending, or wallet funding); `@noir-wallet/sdk` |
| 5 | **AnomaPay** | *Onchain Privacy Made Easy* | **$10,000** | `@anomaorg/anoma-app-sdk` / AnomaPay UX (technical builds, LLM-assisted, or non-code entries) |
| 6 | **Flap** | *Privacy-Powered Token Launches* | **$5,000** | Combine Flap Pool Launch infrastructure with privacy (confidential auctions, private fundraising, rewards) |
| 7 | **Four.meme** | *Private Moves, Public Memes* | **$5,000** | Privacy tools for memecoins / Stock Meme / OpenFour Hub / Boost on BNB Chain |
| 8 | **Privacy Pools** | *Private Payments, Swaps, and Yield* | **$2,500** | 0xbow Privacy Pools v2 SDK (`@0xbow/privacy-pools-core-sdk`) — private payments, swaps, yield |
| 9 | **Hinkal** | *Private Transactions on BNB Chain* | **$2,500** | Hinkal SDK / API / WaaS / MCP end-to-end flow on BNB Chain (checkout, payroll, treasury, agents) |

*Note:* Shielded Labs' **Crosslink** is Zcash's L1 hybrid PoW/PoS consensus upgrade (not the BNB hackathon SDK itself); the hackathon track focuses on ZEC utility on BNB Chain with **NoirWallet** (self-custodial ZEC/EVM browser extension wallet by RHEA Finance).

---

## 2. Deep Dive: Zama Track (`$10,000`)

### Chain Compatibility: BSC Testnet (97) vs Sepolia (11155111)
- **VERIFIED: Zama FHEVM IS LIVE on BNB Smart Chain Testnet (Chain ID `97`).**
  - Zama expanded beyond Ethereum Sepolia (`11155111`) to BSC Testnet (`97`), with mainnet anticipated in early 2027.
  - This directly satisfies the Zama track requirement (*"on the BNB Smart Chain testnet"*).
  - Built-in chain alias in `@zama-fhe/sdk/chains`: `bnb_smart_chain_testnet` (preset `bscTestnet`).
  - Public testnet relayer URL: `https://relayer.testnet.zama.org` (search also surfaced `https://relayer.testnet.zama.cloud` in legacy/community guides — `[VERIFY]` exact active default inside `@zama-fhe/sdk` presets).
  - Machine-readable deployed contract addresses (ACL, Executor, KMSVerifier, InputVerifier, `cUSDCMock`, etc.): **`https://github.com/zama-ai/protocol-registry`** (`[VERIFY]` exact BSC Testnet `97` JSON entries before deployment).

### Current Solidity & JS/TS Stack (2025–2026)
- **Smart Contracts:**
  - `@fhevm/solidity` (v0.14.x+, specifically `v0.14.9+` noted for `ZamaBscConfig` support — `[VERIFY exact latest npm version on install]`)
    - Inherit **`ZamaBscConfig`** (single-chain BSC/BSC Testnet guard; reverts with `ZamaProtocolUnsupported` on wrong chain) OR **`ZamaMultiChainConfig`** (auto-detects `block.chainid`, useful for local Hardhat/Anvil `31337` + BSC Testnet `97`).
    - `[VERIFY IMPORT PATH]`: Search snippets showed both `@fhevm/solidity/config/ZamaBscConfig.sol` and `@fhevm/solidity/config/ZamaConfig.sol` — check installed `node_modules/@fhevm/solidity/config/` immediately after install.
  - `@openzeppelin/confidential-contracts` — official **ERC-7984** confidential fungible token standard (`ERC7984.sol`, encrypted `euint64` balances, `ConfidentialTransfer`, operator permissions via `isOperator`/`OperatorSet`, wrapper utilities for BEP-20 → confidential token).
  - Note on `cUSDT`: Zama's BSC docs/registry reference confidential stablecoins (`cUSDT` / `cUSDCMock`). `[VERIFY]` whether a pre-deployed `cUSDT` already exists on BSC Testnet `97` in `zama-ai/protocol-registry` or if teams deploy their own `ERC7984` wrapper/mock.
- **Tooling (Hardhat vs Foundry):**
  - Hardhat starter: **`zama-ai/fhevm-hardhat-template`** (`https://github.com/zama-ai/fhevm-hardhat-template`)
  - React/dApp starter: **`zama-ai/fhevm-react-template`** (`https://github.com/zama-ai/fhevm-react-template`)
  - Foundry testing library: **`@fhevm/forge`** (`forge-fhevm/FhevmTest.sol`) — supports cleartext mock stack on forks if a native stack isn't loaded (`cleartextChain`), or custom `setFhevmChain(...)`.
- **Frontend / TypeScript SDK (CRITICAL DEPRECATION):**
  - **DEPRECATED:** `@zama-fhe/relayer-sdk` (v0.4.x) — end-of-maintenance late 2026; emits deprecation warnings. Do **not** build new projects on it (or on older `fhevmjs`).
  - **CURRENT:**
    - **`@zama-fhe/sdk`** (GitHub: `https://github.com/zama-ai/sdk`, v3.x `[VERIFY exact npm dist-tag]`) — core TS SDK supporting `viem` and `ethers`.
    - **`@zama-fhe/react-sdk`** — React/Next.js hooks (`ZamaProvider`, encryption/decryption hooks, `@tanstack/react-query` + `wagmi` integration).

### Zama Standard Hackathon Judging Rubric
1. **Use Case & Confidentiality Integration:** Does FHE unlock something impossible on a transparent public chain? Must be core logic (not tacked on).
2. **Technical Implementation & Code Quality:** Clean `@fhevm/solidity` usage, encrypted types (`euint*`, `ebool`), `FHE.fromExternal(handle, inputProof)`, proper ACL calls (`FHE.allowThis`, `FHE.allow`), tests.
3. **End-to-End Functionality & Deployment:** Live contract on **BSC Testnet (97)** + working frontend communicating with deployed contracts.
4. **Documentation & Clarity:** Clear README, architecture diagram, setup guide explaining FHE flow.
5. **Presentation & Demo Quality:** ~3-min video demo walking through problem, user journey, and live privacy proof + public X post.

---

## 3. Deep Dive: Candidate Secondary Sponsor Tracks

### A. Nym (`$10,000`) — Network Privacy for Wallets, Apps and Agents
- **How it works:** Browser-native / Node WASM mixnet client routing HTTP, DNS, and WebSocket traffic via 3-hop Sphinx-encrypted mixnet packets interleaved with cover traffic, hiding user IP, timing, and RPC-to-wallet correlation.
- **Verified npm packages:**
  - `@nymproject/sdk` (core mixnet client; `@nymproject/sdk-full-fat` pre-bundles WASM/workers)
  - `@nymproject/mix-tunnel` (shared background Web Worker hosting `smolmix-wasm`, IPR, DNS caching; supports Node 22+ main thread too)
  - `@nymproject/mix-fetch` (drop-in `fetch` replacement over mixnet via `@nymproject/mix-tunnel`)
  - `@nymproject/mix-websocket` (`MixWebSocket` for WS/WSS streams, e.g., `newHeads`)
  - `@nymproject/mix-dns` (referenced in HackQuest Nym submission *Nymlane* — `[VERIFY npm existence/version before installing]`)
- **Source monorepo:** `https://github.com/nymtech/nym` (`sdk/typescript/`)
- **Track bar & gotchas:**
  - **Strict fail-closed routing (no clearnet fallback):** If mixnet disconnects, requests must fail/halt rather than silently falling back to browser `fetch`, preventing IP leaks.
  - **Proof of routing:** Show network inspection / blocked clearnet test / exit-node IP vs user IP in demo & video.
  - **Exit policy / allowlist risk:** Nym network requesters historically enforced allowlists and now use broader exit policies (blocking abuse ports like SMTP 25). **MUST test early** whether public BSC Testnet RPCs (e.g., `bsc-testnet-rpc.publicnode.com`) and Zama's relayer (`relayer.testnet.zama.org`) are reachable over `@nymproject/mix-fetch` + HTTPS port 443.
  - **WASM bundler & latency:** Requires async WASM/Web Worker bundler config (Next.js/Vite) and has higher per-request latency (ideal for balance checks, encrypted tx submission, decrypt requests, and agent actions — not HFT).
- **Cost / Keys / Network:** **$0, zero API keys, zero KYC, works directly with BSC Testnet (97).**

### B. Privacy Pools by 0xbow (`$2,500`) — Private Payments, Swaps, and Yield
- **Architecture:** ZK-SNARK (**Groth16** / Circom) shielded pools + **ASP (Association Set Provider)** compliance screening that proves funds belong to an approved set without linking deposit/withdrawal addresses.
- **Verified repos & npm:**
  - Core v1: `https://github.com/0xbow-io/privacy-pools-core` (`packages/contracts`, `packages/circuits`, `packages/sdk`)
  - v2 monorepo: `https://github.com/0xbow-io/privacy-pools-v2-monorepo`
  - SDK: `@0xbow/privacy-pools-core-sdk`
- **Chain Compatibility (MAJOR BLOCKER for pairing with Zama):**
  - Production v2 IS deployed on **BSC Mainnet (chain `56`)** (deterministic addresses: PoolVault `0x0Eb42804BF897662aF851370eaeAdcDBEC1b97ed`, Entrypoint `0xca1e072236D231130059eeA6Bfceb7F4e9a1F0C3`, Keystore `0x6E463391c79b7e1A88eF26E0B023f9A6C9938a71`; assets incl. BNB, FDUSD, `ppUSDT`).
  - **BSC Testnet (chain `97`) is NOT officially supported** — official testnet is **Ethereum Sepolia (`11155111`)** with dev ASP.
  - **ERC-7984 compatibility:** No native ERC-7984 integration found in public search (`[UNVERIFIED]`; v2 pools use standard ERC-20/native assets with Groth16 commitments, separate from FHE `euint64` ciphertexts).
- **Verdict:** Splitting Zama (BSC Testnet 97) + Privacy Pools (BSC Mainnet 56 or Sepolia 11155111) creates real chain friction + small prize delta (`$2,500`).

### C. NEAR Intents (`$10,000`) — Confidential Intents
- **Architecture:** Cross-chain intent settlement via **1Click API** (`https://1click.chaindefuser.com`) backed by Defuse Protocol solvers; *Confidential Intents* settles on a **NEAR private shard** (permissioned PBFT, ~200ms finality) and/or TEE enclaves (e.g., Intel TDX via OutLayer) hiding amounts, direction, and timing from MEV.
- **Verified packages & repos:**
  - `@defuse-protocol/one-click-sdk-typescript`
  - `@defuse-protocol/intents-sdk`
  - Core contracts: `https://github.com/near/intents`
  - Example: `https://github.com/nearuaguild/near-intents-1click-example`
- **Prerequisites & Testnet Caveat (`[YOU]` blocker):**
  - Requires a **Partner API Key (`X-API-Key`) or JWT** from the NEAR Intents Partner Dashboard (plus user-signed session token for confidential balances).
  - Production `1click.chaindefuser.com` is **mainnet-first** (BSC Mainnet `56`); testing usually requires small-value mainnet liquidity or third-party TEE sandboxes.
- **Verdict:** Strong `$10k` track, *great* second-choice narrative ("confidential AI treasury agent"), **but** introduces `[YOU]` API-key registration + real mainnet funds + cross-chain settlement split away from Zama's BSC Testnet `97`.

### D. AnomaPay (`$10,000`) — Onchain Privacy Made Easy
- **Architecture:** Shielded pools on EVM powered by Anoma Resource Machine (ARM), Permit2 mint/transfer/burn flows, gas abstraction, passkey/pay-address UX.
- **Verified package & repo:**
  - `@anomaorg/anoma-app-sdk` (GitHub: `https://github.com/anoma/anoma-app-sdk`) — requires `initWasm()` once before app render + `wagmi`/`viem`.
- **Network & Access Caveats (`[YOU]` blocker):**
  - Live V1 lists **BSC Mainnet**, Ethereum, Arbitrum, Monad, Stable (plus Sepolia in SDK docs — BSC Testnet `97` `[UNVERIFIED]`).
  - Uses Anoma/Heliax backend endpoints (`https://backend.anoma.money`, `https://indexer.anoma.money`, `https://envio.anoma.money/v1/graphql`). Official docs note developers should **contact Heliax** to obtain credentials/access if gated.
- **Verdict:** Good UX story, but external backend credential dependency + BSC Mainnet vs Testnet uncertainty makes it riskier than Nym for rapid autonomous build/test.

### E. Brief Check on Remaining Tracks (Not Top Pairings with Zama)
- **Shielded Labs × NoirWallet (`$10,000`):** `@noir-wallet/sdk` + Zcash Wallet Adapter; requires ZEC cross-chain flows & browser extension wallet integration (separate ecosystem/liquidity burden).
- **Flap (`$5,000`):** Flap Pool Launch on BSC (token launch infra; docs on HackQuest portal).
- **Four.meme (`$5,000`):** OpenFour Hub / Boost memecoin ecosystem on BSC.
- **Hinkal (`$2,500`):** Hinkal SDK/API/WaaS/MCP on BSC Mainnet (`$2,500` pool; separate shielded rail overlapping Zama).

---

## 4. Recommended Stackable Track Pairings (Ranked)

### #1 Recommended: **Zama (`$10k`) + Nym (`$10k`) = `$20,000` Combined Pool**
- **Genuine Technical Synergy (Zero Gimmick):**
  - **Zama FHEVM** protects **onchain state & computation** (encrypted `ERC-7984` `cUSDT` balances, confidential payroll/escrow/auction/limit-order amounts, encrypted ACL rules).
  - **Nym Mixnet** protects **network metadata & transport** (routes BSC Testnet JSON-RPC calls, WebSocket `newHeads`, and Zama relayer HTTP encrypt/decrypt requests through 3-hop Sphinx packets with **fail-closed / zero clearnet fallback**).
  - **Why users need both:** Even with perfect FHE onchain, an RPC provider or relayer logging clearnet HTTPS immediately learns *which IP owns which wallet, when it submits encrypted transfers, and when it requests decryption handles*. Combining Zama + Nym closes both the **chain layer** and the **network layer** in one unified BSC Testnet (`97`) app.
- **Shared Network:** Both operate natively on **BNB Smart Chain Testnet (Chain ID `97`)**.
- **`[YOU]` Friction:** Lowest of all pairings — **no paid API keys, no partner JWTs, no Heliax gating, no mainnet funds required** (only free testnet tBNB faucet + standard HackQuest/X/GitHub submission items).
- **Primary Technical Risk to Prototype First (Day 1 Smoke Test):** Verify `@nymproject/mix-fetch` + `@nymproject/mix-websocket` can reach (a) a reliable BSC Testnet RPC endpoint and (b) Zama's `https://relayer.testnet.zama.org` through Nym exit nodes (latency + exit policy). Also include a clear live telemetry panel showing `MIXNET ACTIVE / CLEARNET BLOCKED` + exit vs local check!

### #2 Runner-Up: **Zama (`$10k`) + NEAR Intents (`$10k`) = `$20,000`**
- **Synergy:** Confidential FHE vault/budget rules on BSC Testnet + private cross-chain swap/execution intents via NEAR Confidential Intents.
- **Trade-offs vs #1:** Requires `[YOU]` NEAR Partner API key (`X-API-Key` / JWT) and splits demo between BSC Testnet (`97`) and NEAR Intents mainnet (`56` / real small-value funds) unless simulated with dry quotes (weaker demo).

### #3 Optional Stretch: **Zama (`$10k`) + Privacy Pools (`$2.5k`) = `$12,500`**
- **Synergy:** Interesting "compliant shielded entry (ASP) → confidential ERC-7984 balance" concept.
- **Trade-offs vs #1:** Chain mismatch (BSC Testnet `97` vs BSC Mainnet `56` / Sepolia `11155111`), no native ERC-7984 bridge in Privacy Pools v2, smaller marginal upside (`+$2,500`).

### #4 Not Recommended with Zama: **Zama (`$10k`) + AnomaPay (`$10k`)**
- Overlapping shielded-payment value prop + Heliax backend credential gating + BSC Testnet support unverified.

---

## 5. Verified Starter Repos & npm Package Summary

| Layer | Official Repo / Source | npm Package(s) | Status / Notes |
|---|---|---|---|
| **Zama Contracts** | `zama-ai/fhevm`, `zama-ai/fhevm-hardhat-template` | `@fhevm/solidity` (`v0.14.9+`), `@fhevm/forge` | Use `ZamaBscConfig` / `ZamaMultiChainConfig`; `[VERIFY]` exact import path in `node_modules` |
| **Zama ERC-7984** | `OpenZeppelin/openzeppelin-confidential-contracts` | `@openzeppelin/confidential-contracts` | Confidential fungible token standard (`euint64` balances) |
| **Zama Frontend SDK** | `zama-ai/sdk`, `zama-ai/fhevm-react-template` | `@zama-fhe/sdk`, `@zama-fhe/react-sdk`, `@tanstack/react-query` | Replaces deprecated `@zama-fhe/relayer-sdk` (do NOT use legacy) |
| **Zama Addresses** | `zama-ai/protocol-registry` | — | Check BSC Testnet (`97`) `bnb_smart_chain_testnet` JSON |
| **Nym Mixnet / Transport** | `nymtech/nym` (`sdk/typescript/`) | `@nymproject/sdk`, `@nymproject/mix-tunnel`, `@nymproject/mix-fetch`, `@nymproject/mix-websocket` | Check `@nymproject/mix-dns` existence on npm `[UNVERIFIED]`; enable WASM + Web Worker bundling |
| **Privacy Pools (ref)** | `0xbow-io/privacy-pools-v2-monorepo`, `0xbow-io/privacy-pools-core` | `@0xbow/privacy-pools-core-sdk` | BSC Mainnet `56` / Sepolia `11155111` (not BSC Testnet `97`) |
| **NEAR Intents (ref)** | `near/intents`, `nearuaguild/near-intents-1click-example` | `@defuse-protocol/one-click-sdk-typescript`, `@defuse-protocol/intents-sdk` | Requires `X-API-Key`/JWT; mainnet-first |
| **AnomaPay (ref)** | `anoma/anoma-app-sdk` | `@anomaorg/anoma-app-sdk` | Requires `initWasm()`; Heliax backend creds |

---

## 6. Sources Consulted
- HackQuest BNB Privacy Hackathon: `https://www.hackquest.io/hackathons/BNB-Privacy-Hackathon`
- BNB Chain official announcement (`bnbchain.org`) & `egamers.io` track breakdown
- Zama docs & blog (`zama.org`): BSC Testnet expansion, `ZamaBscConfig`, `ZamaMultiChainConfig`, `relayer.testnet.zama.org`, SDK deprecation notice
- Zama GitHub (`zama-ai/sdk`, `zama-ai/protocol-registry`, `zama-ai/fhevm-hardhat-template`, `zama-ai/fhevm-react-template`, `@fhevm/forge`)
- OpenZeppelin (`OpenZeppelin/openzeppelin-confidential-contracts`, ERC-7984)
- Nym (`github.com/nymtech/nym`, npm `@nymproject/sdk`, `@nymproject/mix-tunnel`, `@nymproject/mix-fetch`, `@nymproject/mix-websocket`, Nym exit policy docs, HackQuest *Nymlane* reference)
- 0xbow Privacy Pools (`github.com/0xbow-io/privacy-pools-core`, `privacy-pools-v2-monorepo`, `privacypools.com`, `0xbow.io`)
- NEAR Intents (`intents.near.org`, `near-intents.org`, `github.com/near/intents`, `github.com/nearuaguild/near-intents-1click-example`)
- AnomaPay (`docs.anoma.net` / `anoma.net`, `github.com/anoma/anoma-app-sdk`)
- Shielded Labs / NoirWallet (`shieldedlabs.net`, BNB Chain blog on NoirWallet)
