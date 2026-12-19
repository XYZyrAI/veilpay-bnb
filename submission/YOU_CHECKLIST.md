# VeilPay — `[YOU]` Founder Execution Checklist

Everything requiring human logins, wallets, faucet clicks, external publishing, or organizer Q&A.
**Total cash cost:** **`$0`** (BSC Testnet `97` + free Vercel/GitHub/YouTube/X tiers).  
**Deadline:** **`2027-01-15T23:59:00Z`** (`2027-01-16 06:59 ICT`).

---

## Phase 0 — Accounts & Testnet Prep (~15 min, `$0`)

- [ ] **1. Log in / register on HackQuest (`~3 min`, `$0`)**
  - URL: `https://www.hackquest.io/hackathons/BNB-Privacy-Hackathon`
  - Register with your **`XYZyrAI`** builder email/wallet (isolate from personal accounts!).
- [ ] **2. *(High-leverage)* RSVP to Zama Developer Office Hours (`~1 min`, `$0`)**
  - When: **Tuesday, Dec 22, 2026 at 10:00 UTC (17:00 ICT)**
  - URL: `https://luma.com/zama-bnb-workshop` (backup help: `developer@zama.org`)
  - Tip: Ask about any BSC Testnet `cUSDCMock` faucet tip, `relayer.testnet.zama.org` quirks, or mainnet ETA.
- [ ] **3. *(Optional, for Option B upside)* Ask multi-entry rule in BNB Hack Telegram (`~2 min`, `$0`)**
  - TG: `https://t.me/+MhiOLT0YUnlmNWFk` (or email `gwen.m@bnbchain.org`)
  - Copy-paste question:
    > *"Hi team — HackQuest's Custom Track field is single-select. Can one builder submit a flagship app to Zama and a separate companion repo (e.g., Nym mixnet RPC gateway/report) to the Nym track, or is it strictly 1 project per team? Thanks!"*
- [x] **4. Create a dedicated fresh BSC Testnet deployer wallet & fund with testnet BNB (`~5 min`, `$0`)** — **DONE `2026-12-19`**
  - Deployer: `0x1B959d363bd3883886d1C4c3b1478FaC58F9988a` (key stored strictly in gitignored `contracts/.env`).
  - Funded `0.10 tBNB`; minted `10,000 USDCMock` (`0x7d6ff84e...`), approved & wrapped `5,000 cUSDCMock` (`0x22da6836...`), granted `setOperator(VeilPayVault, 2030-01-01)` (`0xda79e0b2...`). Remaining gas: `0.0998 tBNB`.

---

## Phase 1 — Deploy `VeilPayVault` on BSC Testnet (~10 min, `$0`) — **DONE `2026-12-19`**

- [x] **5. Run Foundry deployment script with your fresh testnet key** — **DONE `2026-12-19`**
  - Deployed `VeilPayVault` at [`0x2511Bc07c7A6BC582E0afDd54029BCa8e945007C`](https://testnet.bscscan.com/address/0x2511Bc07c7A6BC582E0afDd54029BCa8e945007C) (block `149399995`, gas `2,930,068`, `Protocol ID: 10001`).
- [x] **6. Record & share deployed address (NO private key!)** — **DONE `2026-12-19`**
  - Deploy tx: [`0x3c0cb92bd05d7c1e7106751a216c34c1aada0cc2cde26328ae91c0e4c6e8bef5`](https://testnet.bscscan.com/tx/0x3c0cb92bd05d7c1e7106751a216c34c1aada0cc2cde26328ae91c0e4c6e8bef5). Wired into `web/src/config/contracts.ts`, `web/.env`, `README.md`, `contracts/CONTRACT_INTERFACE.md`, and `submission/`.
- [x] **7. Verify contract source** — **DONE `2026-12-19`**
  - Verified **`exact_match`** on Sourcify (creation + runtime, match ID `62633567`, job [`5c0c7763-b5ca-4542-9d6f-7eaa38932010`](https://sourcify.dev/server/verify-ui/jobs/5c0c7763-b5ca-4542-9d6f-7eaa38932010)) and queued on Etherscan/BscScan v2.

---

## Phase 2 — Privacy Audit, GitHub Push & Vercel Deploy (~15 min, `$0`)

- [ ] **8. Confirm privacy audit passes BEFORE pushing**
  - Walk through `submission/SECURITY_PRIVACY_AUDIT.md` — confirm zero `.env` files, zero private keys, zero WhatsApp/phone numbers, zero personal home IPs in `web/public/routing-report.json`.
- [ ] **9. Create public GitHub repo under `XYZyrAI` & push (`~5 min`, `$0`)**
  ```powershell
  cd c:\Users\PC\.gemini\antigravity\scratch\BuildingCryptoBounties\work\hackquest-bnb-privacy
  git init
  git add .
  git status   # double-check NO .env, NO broadcast/, NO private files staged!
  git commit -m "feat: VeilPay confidential payroll & escrow (Zama FHE + Nym Mixnet)"
  gh repo create XYZyrAI/veilpay-bnb --public --source=. --remote=origin --push
  ```
- [ ] **10. Deploy `web\` to Vercel (`~5 min`, `$0`)**
  - Either run `cd web; npx.cmd vercel --prod` or connect `XYZyrAI/veilpay-bnb` on `https://vercel.com` with:
    - Root Directory: `web`
    - Framework Preset: `Vite`
    - Env Vars:
      - `VITE_VEILPAY_VAULT_ADDRESS = 0x<DEPLOYED_VAULT_ADDRESS>`
      - `VITE_X_POST_URL = https://x.com/XYZyrA0/status/...` *(optional — can update after posting)*
      - `VITE_GITHUB_URL = https://github.com/XYZyrAI/veilpay-bnb` *(optional)*
  - `vercel.json` already sets SPA rewrites + `COOP`/`COEP`/`no-referrer` headers, and the lazy Nym chunk (`18.45 MB`) fits easily under Vercel's 100 MB limit. `web/public/routing-report.json` is already live-verified (`4/4` Nym flows, redacted clearnet IP).
  - Open the live HTTPS URL in an incognito tab and confirm BSC Testnet telemetry + Nym Routing Report tab render cleanly.

---

## Phase 3 — Smoke Test Live Demo, Video & X Post (~35 min, `$0`)

- [ ] **11. Perform 1 real end-to-end demo run on BSC Testnet (`~10 min`, `$0`)**
  - Connect wallet to BSC Testnet (`97`) -> approve/fund treasury (or wrap `USDCMock -> cUSDCMock`) -> execute a sample batch payroll (including 1 over-cap item) -> capture clean screenshots + BscScan tx links.
- [ ] **12. Record / approve 3:00 pitch video & upload to YouTube `@XYZyrAI` (`~20 min`, `$0`)**
  - Follow `submission/VIDEO_PITCH_3M_SCRIPT.md` (`1280×720`, Emma TTS, `.srt` captions, `xyzyrai-watermark.png`, **≤ 3:00 exact**!).
  - Upload to **YouTube `@XYZyrAI`** (`https://studio.youtube.com`, Visibility: **Public** or **Unlisted** — prefer Public for judges!). Copy `youtu.be/...` link.
- [ ] **13. Post flagship tweet (and optional thread) from `@XYZyrA0` (`~5 min`, `$0`)**
  - Follow `submission/X_INTRO_POST.md` on **`https://x.com/XYZyrA0`** (verify `@` mentions autocomplete!).
  - Copy the exact tweet URL (`https://x.com/XYZyrA0/status/...`).

---

## Phase 4 — Final HackQuest Submission & Post-Win KYC (~5 min)

- [ ] **14. Submit on HackQuest before `2027-01-15T23:59:00Z`**
  - URL: `https://www.hackquest.io/hackathons/BNB-Privacy-Hackathon`
  - Paste all 4 verified public URLs + select Custom Track: **`Zama`** from `submission/HACKQUEST_SUBMISSION_FIELDS.md`.
  - Verify submission confirmation screenshot & check all links open publicly in incognito!
- [ ] **15. Post-judging (`2027-01-22`+) — KYC on payout if selected**
  - Monitor HackQuest notifications / `XYZyrAI` email. Complete standard sponsor KYC only if awarded a `cUSDT` prize.
