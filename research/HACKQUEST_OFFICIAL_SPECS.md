# HackQuest BNB Privacy Hackathon — Official Verified Specs
*Extracted verbatim from `https://www.hackquest.io/hackathons/BNB-Privacy-Hackathon` RSC payload & live official docs on `2026-12-19`.*

## 1. Hackathon Metadata & Timeline
- **Hackathon ID:** `84351643-c453-409b-a5f6-3fcc035cfaa8`
- **Alias / URL:** `https://www.hackquest.io/hackathons/BNB-Privacy-Hackathon`
- **Host:** BNB Chain (`gwen.m@bnbchain.org`)
- **Mode:** ONLINE | **Total Pool:** `$65,000` (+ `$120,000` AWS cloud credits non-cash, details forthcoming)
- **Live Stats (as of 2026-12-19 12:32 UTC):** `537` participants, `174` projects, `128,967` views
- **Registration & Submission Open:** `2026-12-15T12:00:00Z`
- **Submission Close:** **`2027-01-15T23:59:00Z`** (`2027-01-16 06:59 ICT`)
- **Reward / Judging Announcement:** `2027-01-22T23:59:00Z`
- **Community:** TG `https://t.me/+MhiOLT0YUnlmNWFk` | Discord `https://discord.gg/bnbchain` | X `https://x.com/BNBCHAIN`
- **Zama Developer Office Hours:** **Tuesday, Dec 22, 2026 at 10:00 UTC (17:00 ICT)** — `https://luma.com/zama-bnb-workshop` (help: `developer@zama.org`)

## 2. Exact HackQuest Submission Form Fields
Every HackQuest submission requires:
1. `Codebase URL` (mandatory, max 300 chars)
2. `App website URL` (mandatory, max 300 chars)
3. `URL of your X post introducing the product` (mandatory, max 300 chars)
4. `Video pitch URL` (mandatory, max 300 chars — up to 3 minutes for Zama & Privacy Pools)
5. `Custom Track` (optional in schema, **`selectionMode: "single"`** — **ONE track selectable per HackQuest submission!**)

> **Critical stacking rule:** Because `Custom Track` is `selectionMode: "single"`, one HackQuest submission entry picks ONE sponsor track (`Zama`). Before submitting a second separate entry for another track (e.g., `Nym`), `[YOU]` must confirm in the BNB Hack Telegram (`https://t.me/+MhiOLT0YUnlmNWFk`) or with `gwen.m@bnbchain.org` whether duplicate/multi-entry submissions from the same builder are allowed.

## 3. All 9 Sponsor Tracks Summary ($65,000 Total)

| # | Sponsor Track | Prize Pool & Split | Network Req | Key Deliverables & Judging Rubric |
|---|---|---|---|---|
| 1 | **NEAR Intents** — Confidential Intents | `$10,000` (split pending) | NEAR Confidential Intents | Choose 1 nomination: confidential agents / DeFi / payments. Rubric: Originality, Real-world applicability, Production readiness. |
| 2 | **Zama** — Confidential Onchain Finance *(PRIMARY)* | **`10,000 cUSDT`** across up to **5 winners** (`3,500 / 2,500 / 2,000 / 1,000 / 1,000 cUSDT`) | **BSC Testnet (chain ID `97`)** | Functioning BSC testnet deployment + live web demo + smart contract & frontend code + clear docs + `3m` video pitch + X thread/article. Rubric: **Use case, Confidentiality design (explain what stays encrypted & who can decrypt it), Functionality on BSC testnet, UX, Mainnet readiness (clean, tested, documented code)**. |
| 3 | **Shielded Labs × NoirWallet** — Bringing ZEC to BNB Chain | `$10,000` (split pending) | Zcash + BNB Chain | Verifiable ZEC flow (adapter encouraged). Rubric: Functionality, ZEC adoption, BNB Chain value, UX, Adoption potential. |
| 4 | **AnomaPay** — Onchain Privacy Made Easy | `$10,000` (split pending) | AnomaPay | Non-code & LLM-assisted welcome. Provisional rubric: AnomaPay integration/use, Real user value, Ease of use, Quality of result. |
| 5 | **Nym** — Network Privacy for Wallets, Apps and Agents *(BEST STACKABLE COMPLEMENT)* | `$10,000` (split pending) | BNB Chain (testnet or mainnet) + Nym Mixnet | BNB wallet/dApp/agent routing traffic via `@nymproject/mix-fetch` (or `smolmix`). **Required Routing Report:** (1) mixnet vs clearnet list & exceptions, (2) source-IP echo comparison w/ vs w/o mixnet, (3) bypass detection/prevention check, (4) latency comparison for `≥3` real flows. Rubric: **Network-flow coverage 30%, Routing report 25%, E2E BNB functionality 25%, Use of BNB stack 20%**. *(Note: out-of-scope = grid trading, MEV swaps, bulk uploads, B402 merchant-facilitator, onchain address privacy.)* |
| 6 | **Flap** — Privacy-Powered Token Launches | `$5,000` (split pending) | BNB Chain + Flap Pool Launch | Preliminary requirements; integrate Flap Pool Launch with privacy tech. |
| 7 | **Four.meme** — Private Moves, Public Memes | `$5,000` (`$3,000` / `$2,000`) | BNB Chain / simulated OK | OpenFour Hub/Boost encouraged + partner Google Form `https://forms.gle/PHLkDp7UPaMd7tog8`. Provisional rubric: Privacy & threat model 30%, Ecosystem fit 25%, Innovation 20%, Execution 15%, UX 10%. |
| 8 | **Privacy Pools v2** — Private Payments, Swaps, and Yield | `$2,500` | BNB Chain **mainnet** (live `chainId 56`) or testnet *(SDK default is Sepolia; official BNB deployment is mainnet `56` requiring archive RPC)* | Privacy Pools v2 TS SDK (`deposit`, `transfer`, `withdrawal`, `swap`, or `yield`) + `3m` video. Rubric: Real-world usefulness 30%, v2 features 25%, UX 20%, Privacy design 15%, Tech execution 10%. |
| 9 | **Hinkal** — Private Transactions on BNB Chain | `$2,500` | **BNB Chain MAINNET required** | Hinkal SDK/API/WaaS/MCP end-to-end flow on mainnet (costs real gas/funds). Provisional rubric: Real-world usefulness, E2E mainnet integration, Privacy design, Usability. |

## 4. Verified Zama Protocol Addresses on BSC Testnet (Chain ID `97`)
Source: `https://docs.zama.org/protocol/solidity-guides/foundry/reference/chains-and-rpc`
- **Relayer URL:** `https://relayer.testnet.zama.org`
- **`acl`:** `0x9Adac873Ae2f737AF011f0778305Cff0B220ac36`
- **`fhevmExecutor`:** `0x24f6bBCd97E2FE90E43cb9C32B89A9828d8Ece08`
- **`inputVerifier`:** `0xDd378841F0125656b97818d9d371e1027Df4c424`
- **`kmsVerifier`:** `0x1F7CAD0c05fDED5F988683AdfDB4F242b310cdcB`
- **`protocolConfig`:** `0xC320dd3d4e15D8E4c20dff42fE09Aa936A88b3ED`
- **`decryption` (gateway):** `0x5D8BD78e2ea6bbE41f26dFe9fdaEAa349e077478`
- **`inputVerification` (gateway):** `0x483b9dE06E4E4C7D35CCf5837A1668487406D955`

**Zama BSC Testnet Mock Tokens (from HackQuest track card):**
- **Confidential token registry:** `0x84c5B9669b1BA109D31096c64AFEF1473Ac4Db43`
- **`cUSDCMock`:** `0xbD875FBC6048461f703691793049Da082CeF9e78` (verified live on BSC Testnet!)
- **`USDCMock`:** `0xf468c93b4f9c5fc72698d0674b7c5c61ced124dc`

**Official Zama Packages & Templates (verified 2026-12-19):**
- Foundry template: `https://github.com/zama-ai/fhevm-foundry-template` (`@fhevm-solidity 0.14.9`, `@fhevm-forge 0.14.1`, `@encrypted-types 0.0.4`, `forge-std 1.11.0`, `solc 0.8.27`, `evm_version = "cancun"`)
- npm `@fhevm/solidity`: `0.13.4` | `@zama-fhe/relayer-sdk`: `0.4.5` | `@openzeppelin/confidential-contracts`: `0.5.3`
- npm `@nymproject/mix-fetch`: `3.1.2`

## 5. Verified Nym Integration Facts
Source: `https://nym.com/docs/developers/mix-fetch`
- `@nymproject/mix-fetch` (`3.1.2`) runs in **browser, WebView, or Node.js 22+** (local Node is `v26.15.0`).
- Uses `smolmix-wasm` (`smoltcp` TCP/IP + `rustls` TLS) -> WebSocket to entry gateway -> **3-hop Nym mixnet** -> IPR exit gateway -> HTTPS destination (end-to-end TLS!).
- Works with `viem` and `ethers` (supports `EthersGetUrlResponse` / custom `fetchFn`!).
