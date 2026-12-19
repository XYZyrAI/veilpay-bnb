# HackQuest BNB Privacy Hackathon — Official Submission Fields

- **Hackathon URL:** `https://www.hackquest.io/hackathons/BNB-Privacy-Hackathon`
- **Submission Deadline:** **`2027-01-15T23:59:00Z`** (`2027-01-16 06:59 ICT`)
- **Reward Announcement:** `2027-01-22T23:59:00Z`
- **Builder Identity:** `XYZyrAI` · GitHub `https://github.com/XYZyrAI` · X `@XYZyrA0` · YouTube `@XYZyrAI`

> **CRITICAL:** Every URL field below has a **300-character limit** and is **mandatory**. Replace all `[TO BE FILLED]` placeholders with live, publicly accessible URLs verified in an incognito window before clicking Submit!

---

## 1. Exact Copy-Paste Form Fields

| # | HackQuest Form Field | Required? | Max Length | Exact Value to Paste |
|---|---|---|---|---|
| 1 | `Codebase URL` | **Mandatory** | 300 chars | `https://github.com/XYZyrAI/veilpay-bnb` |
| 2 | `App website URL` | **Mandatory** | 300 chars | `https://veilpay-bnb-xi.vercel.app` |
| 3 | `URL of your X post introducing the product` | **Mandatory** | 300 chars | `[TO BE FILLED — e.g. https://x.com/XYZyrA0/status/...]` |
| 4 | `Video pitch URL` | **Mandatory** | 300 chars | `[TO BE FILLED — e.g. https://youtu.be/... (exact ≤ 3:00 runtime!)]` |
| 5 | `Custom Track` | Optional in schema (`selectionMode: "single"`) | Single select | **`Zama`** — Confidential Onchain Finance (`10,000 cUSDT`, 5 winners) |

---

## 2. Optional Project Summary / Description (If Form Shows Text Box)

**Short Tagline (≤ 80 chars):**
```text
Encrypted payroll & escrow (Zama FHE) over 3-hop Nym Mixnet on BNB Testnet.
```

**Full Description (if accepted by form):**
```text
VeilPay solves the double privacy leak of onchain payroll on BNB Smart Chain Testnet (chainId 97):

1. On-chain confidentiality (Zama FHEVM + ERC-7984 cUSDCMock):
   - Treasury balances, period budget caps, batch salaries, aggregate totals, and vendor milestone escrows remain encrypted as `euint64` ciphertexts.
   - Branchless budget-cap enforcement (`FHE.le` + `FHE.select`) silently zeroes over-cap payments instead of reverting and leaking runway headroom (MAX_BATCH_SIZE = 7 tuned inside Zama's 5M HCU depth cap; 17/17 @fhevm/forge tests passing).
   - Fine-grained selective disclosure: employees decrypt only their own payslips and share single-run proofs via `sharePayslipWith` / `shareTotalPaidWith`; designated auditors decrypt aggregate period totals only.

2. Network-layer anonymity (Nym Mixnet via @nymproject/mix-fetch@3.1.2):
   - Live-verified 4/4 Clearnet vs 4/4 Nym 3-hop Sphinx mixnet routing (IP rotated to exit IPR, warm cUSDCMock.symbol() 965ms / 3.07x, tunnel boot 13.98s, clearnet home IP redacted).
   - Strict Fail-Closed Guard verified (0 calls to globalThis.fetch when tunnel disconnected) + transparent Clearnet Exception Register.

Deployed VeilPayVault (BSC Testnet 97): 0x2511Bc07c7A6BC582E0afDd54029BCa8e945007C (Sourcify exact_match)
Deploy Tx: 0x3c0cb92bd05d7c1e7106751a216c34c1aada0cc2cde26328ae91c0e4c6e8bef5
Official cUSDCMock: 0xbD875FBC6048461f703691793049Da082CeF9e78
```

---

## 3. Track Selection Decision (Single-Select Constraint)

Because HackQuest enforces **`selectionMode: "single"`** on `Custom Track`, one submission entry can select **only ONE sponsor track**.

### Recommended Pick: **Option A — Submit Flagship VeilPay to `Zama` Only**
Why Option A wins right now:
1. **Highest EV & cleanest rubric fit:** `Zama` distributes `10,000 cUSDT` across **5 winners** (`3,500 / 2,500 / 2,000 / 1,000 / 1,000 cUSDT`), directly rewards VeilPay's core FHEVM + ERC-7984 architecture on BSC Testnet (`97`), and gives VeilPay a differentiated network-privacy bonus story (`Nym Mixnet`) that stands out from plain Zama demos.
2. **Zero disqualification risk:** Submitting a single flagship entry respects HackQuest's `single` track rule without risking a duplicate-entry rejection.
3. **Zero extra build/video/X overhead:** Ships one polished repo, one deployed app, one X thread, and one 3:00 video well ahead of the `2027-01-15` deadline (with room to refine after Zama's Dec 22 office hours!).

### Side-by-Side Differences

| Dimension | Option A: Flagship VeilPay → `Zama` Only *(Recommended)* | Option B: `Zama` + Separate Companion `Nym` Entry *(After TG Confirmation)* |
|---|---|---|
| **Prize Pool Exposure** | `10,000 cUSDT` (5 winners: `3.5k / 2.5k / 2k / 1k / 1k`) | Potentially `$20,000` (`10k cUSDT` Zama + `$10k` Nym, Nym split pending) |
| **`[YOU]` Setup Effort & Time** | **Low** — 1 HackQuest form, 1 repo, 1 demo, 1 X post, 1 video | **Medium** — first ask BNB Hack TG / `gwen.m@bnbchain.org` for written OK, then submit a 2nd distinct entry (e.g., standalone **VeilRPC / Nym BSC Testnet RPC Gateway**) |
| **Ongoing Maintenance** | Minimal — 1 codebase to harden & polish before `2027-01-15` | Moderate — 2 demos, 2 READMEs, 2 X posts/videos to keep distinct & accurate |
| **Technical Fit / Rubric Strength** | Very high — 100% aligned with Zama's 5 criteria + unique Nym differentiator | High **only if** organizer allows 2 entries AND companion Nym repo has standalone utility (routing report, bypass guard, latency suite) |
| **Rule / DQ Risk** | None | **Non-zero** unless explicitly approved in writing by BNB Hack organizers |
| **Switching Cost Later** | Easy — you can start with Option A today and add Option B *later* before `2027-01-15` if TG approves | Slightly harder to untangle if a duplicate entry is flagged after submitting |

### Detailed Pros & Cons

**Option A — Flagship VeilPay → `Zama` Only *(Recommended)***
- **Pros:** Zero rule/DQ risk; deepest single-project polish; hits all 5 Zama criteria + showcases Nym Mixnet as genuine defense-in-depth; maximizes chances of landing a top-5 `cUSDT` slot (`3,500–1,000 cUSDT`).
- **Cons / Trade-offs:** Does not separately enter Nym's `$10,000` track pool under the `single`-select form. No extra `[YOU]` organizer-approval gate needed.

**Option B — Ask BNB Hack TG & Submit Separate Companion `Nym` Entry**
- **Pros:** Potentially unlocks a second `$10,000` prize pool using Nym routing + fail-closed proxy code you are already building (`@nymproject/mix-fetch`).
- **Cons / Trade-offs:** **`[YOU]` prerequisite:** must ask in BNB Hack Telegram (`https://t.me/+MhiOLT0YUnlmNWFk`) or email `gwen.m@bnbchain.org` whether the same builder may submit a second separate project (and verify what Nym judges expect for a standalone repo so it isn't penalized as a duplicate!). Requires a second clean repo/deploy/X post/video and splits polish time.

### Clear Tie-Breaker & Next Step
- **Choose Option B instead if** an organizer in BNB Hack Telegram explicitly confirms *in writing* that the same builder may submit two separate projects (e.g., `VeilPay` for `Zama` and a standalone `Nym BSC Testnet RPC Gateway / Routing Bench` for `Nym`) **and** you have ~2 extra hours before `2027-01-15`.
- **Next Action:** Lock **Option A (`Zama`)** as the default submission path right now, and optionally drop a 2-sentence question in `https://t.me/+MhiOLT0YUnlmNWFk` asking about multi-entry rules so you can unlock Option B without risk.
