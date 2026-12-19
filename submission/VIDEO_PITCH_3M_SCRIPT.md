# VeilPay — 3:00 (180s) Video Pitch Script & Production Spec

- **Channel:** YouTube `@XYZyrAI` (`https://www.youtube.com/@XYZyrAI`, channel `UCvHyZwkkHrk4s5lajlkdHHQ`)
- **Format:** `1280×720` MP4 · `30 fps` · Exact runtime **3:00 (`180s`)** (matches Zama track ≤ 3m limit!)
- **TTS Voice:** **Emma (`en-US-EmmaMultilingualNeural`)** via `edge-tts` (`rate="+0%"`, warm confident technical tone, matching `.srt` subtitles)
- **Watermark:** `xyzyrai-watermark.png` (`150×150`, bottom-right corner, ~75% opacity, `Entire video`)
- **Honesty Rule:** Replace all `[TO BE FILLED]` metrics/tx hashes/addresses with verified real outputs before recording! **Never** show fake tx hashes or personal home IPs on screen.

---

## Visual & Thumbnail Copy

- **Thumbnail Title (max 5 words):** `PRIVATE PAYROLL. ZERO LEAKS.`
- **Thumbnail Sub-badge:** `ZAMA FHE + NYM MIXNET · BNB`
- **Palette:** Midnight Obsidian `#0B0F1A`, Mint-Emerald `#14F195` (verified / Mixnet), Electric-Violet `#9945FF` (FHE ciphertext), Gold `#F0B90B` (BSC Testnet 97)
- **YouTube Title:** `VeilPay: Confidential Payroll & Escrow on BNB Chain (Zama FHE + Nym Mixnet)`
- **YouTube Description:**
  ```text
  VeilPay is a confidential batch payroll, branchless encrypted treasury budget cap, and vendor milestone escrow dApp on BNB Smart Chain Testnet (chainId 97).

  • On-chain privacy: Zama FHEVM + ERC-7984 cUSDCMock (euint64 balances, branchless FHE.select cap enforcement, selective auditor & lender disclosure)
  • Network privacy: @nymproject/mix-fetch 3-hop Sphinx mixnet routing with Strict Fail-Closed Guard and transparent Clearnet Exception Register

  Built by XYZyrAI for the HackQuest BNB Privacy Hackathon (Zama Track — Confidential Onchain Finance).

  GitHub: https://github.com/XYZyrAI/veilpay-bnb
  Live Demo: https://veilpay-bnb-xi.vercel.app
  BSC Testnet VeilPayVault: 0x2511Bc07c7A6BC582E0afDd54029BCa8e945007C
  X Post: https://x.com/XYZyrA0/status/2134301126845689885

  Chapters:
  0:00 The Double Privacy Leak
  0:25 Introducing VeilPay
  0:50 Live Demo — Treasury & Branchless Batch Payroll
  1:30 Payslips, Selective Disclosure & Escrow
  2:00 Confidentiality Matrix & Auditor Controls
  2:22 Nym Mixnet Routing & Fail-Closed Guard
  2:45 Mainnet Readiness & Close
  ```
- **YouTube Tags:** `BNB Chain, HackQuest, BNB Privacy Hackathon, Zama, FHEVM, ERC-7984, Nym Mixnet, Confidential Payroll, DeFi Privacy, Web3, XYZyrAI`

---

## Timestamped Narration Script (`0:00` – `3:00`)

### `0:00 – 0:25` (25s) · Hook — The Double Privacy Leak
- **Screen / Visual Cue:** Split-screen dark graphic (`#0B0F1A`): left shows a blurred mock BscScan table leaking salaries (`$8,500`, `$12,000`) and a red `REVERT: ExceedsBudget` flash; right shows an RPC server diagram logging `IP: x.x.x.x -> 0xWallet`. Smooth wipe to VeilPay hero header.
- **TTS Note (Emma):** Crisp, measured hook. Slight pause after *"twice."*
- **Narration (~58 words):**
  > "Paying a team onchain today leaks twice. First, public tokens expose every salary, bonus, and remaining treasury dollar forever—and even a normal `if` check revert leaks your budget ceiling. Second, every RPC call hands your IP address straight to the node provider next to your wallet. So even encrypted payments still leak who is calling, and when."

### `0:25 – 0:50` (25s) · Solution — Introducing VeilPay
- **Screen / Visual Cue:** Clean animated architecture flow matching the README Mermaid diagram: `Browser -> Nym mix-fetch (3-hop) -> BSC Testnet RPC -> VeilPayVault + cUSDCMock (ERC-7984) -> Zama FHEVM`. Badge overlay: `BSC Testnet (97) · MIT Open Source`.
- **TTS Note (Emma):** Clear, upbeat clarity. Emphasize *"on-chain"* and *"over the wire."*
- **Narration (~60 words):**
  > "Meet VeilPay—built for the HackQuest BNB Privacy Hackathon. Encrypted on-chain with Zama FHEVM and ERC-7984 confidential USDC, and anonymous over the wire with Nym Mixnet. Organizations get confidential batch payroll, branchless budget-cap enforcement, vendor milestone escrow, and selective auditor disclosure—all running natively on BNB Smart Chain Testnet, with zero plaintext salary amounts ever hitting the ledger."

### `0:50 – 1:30` (40s) · Live Demo — Treasury & Branchless Batch Payroll
- **Screen / Visual Cue:** Screen capture of VeilPay **Treasury & Payroll** tab on BSC Testnet (`97`). Highlight live `cUSDCMock` telemetry (`0xbD87...e78`), Fund Treasury action, Set Encrypted Budget Cap (`euint64`), and Batch Payroll Composer with 3 recipients where 1 deliberately exceeds the remaining cap. Show resulting on-chain event / ciphertext handles (`0x...`) with zero revert and zero plaintext amounts. *(If recording before live deploy, explicitly call out Interactive Audit Preview badge—never fake a tx hash!)*
- **TTS Note (Emma):** Steady walkthrough pace; pause slightly on *"silently resolves to zero."*
- **Narration (~92 words):**
  > "Here in the Treasury tab, VeilPay reads live ERC-7984 `cUSDCMock` state directly from BSC Testnet. The treasurer deposits funds and sets an encrypted period budget cap as an `euint64`. In Batch Payroll, each salary arrives with a zero-knowledge input proof. Instead of reverting when a payout exceeds remaining runway—which would leak the cap—VeilPay uses branchless `FHE.le` and `FHE.select`. An over-cap line silently resolves to zero, valid payments still settle via `confidentialTransfer`, and BscScan records only opaque ciphertext handles and memo hashes."

### `1:30 – 2:00` (30s) · Payslips, Selective Disclosure & Vendor Escrow
- **Screen / Visual Cue:** Switch to **Payslips & Escrow** tab. Click employee EIP-712 decrypt flow (showing decrypted salary only to authorized wallet, denied for another wallet). Highlight `sharePayslipWith` single-run verifier action. Pan down to Vendor Milestone Escrow (`createEscrow`, `releaseEscrow`, deadline-gated `refundEscrow`).
- **TTS Note (Emma):** Confident, product-focused.
- **Narration (~70 words):**
  > "In Payslips and Escrow, each employee holds ACL rights to decrypt only their own salary handle via EIP-712 signature and Zama's KMS—never a teammate's. Need proof of income for a landlord or lender? One call to `sharePayslipWith` reveals a single run without exposing career earnings. For contractors, milestone escrow locks encrypted `cUSDCMock` until release—or refunds cleanly back to treasury after the deadline."

### `2:00 – 2:22` (22s) · Confidentiality Matrix & Auditor Controls
- **Screen / Visual Cue:** Switch to **Privacy Matrix & Auditor** tab. Highlight the 4-column table: `Public on BscScan` | `Encrypted euint64` | `Authorized Decryptors` | `Hidden by Nym`. Show `setAuditor` and `grantAuditorPeriodAccess`.
- **TTS Note (Emma):** Crisp rubric alignment.
- **Narration (~52 words):**
  > "Compliance shouldn't mean stripping everyone's privacy. Our Confidentiality Matrix spells out exactly what stays encrypted and who can decrypt it. With per-period grants, an auditor can verify aggregate payroll spend and treasury balance—never individual salaries—and access can be revoked anytime. Meanwhile, every event on-chain emits handles and hashes only."

### `2:22 – 2:45` (23s) · Nym Mixnet Routing Report & Fail-Closed Guard
- **Screen / Visual Cue:** Switch to **Nym Routing Report** tab. Toggle `Clearnet -> Nym Mixnet -> Strict Fail-Closed Guard`. Show live measured cards: `4/4` Clearnet, `4/4` Nym Mixnet, redacted Clearnet IP (`x.x.x.x`), exit IPR `194.29.186.186`, `ipChanged: true`, tunnel boot `13.98s`, warm `cUSDCMock.symbol()` `314ms -> 965ms (3.07x)`, fail-closed `0` calls to `globalThis.fetch`, and the **Clearnet Exception Register**.
- **TTS Note (Emma):** Emphasize honesty and engineering rigor.
- **Narration (~55 words):**
  > "At the network layer, toggling Nym Mixnet routes browser RPC reads through `@nymproject/mix-fetch`—a three-hop Sphinx mixnet with end-to-end TLS. In live testing, all four flows succeeded: IP rotated cleanly, warm `cUSDCMock` reads hit 965 milliseconds, fail-closed blocking stopped clearnet fallback completely, and static hosting and wallet broadcasts remain transparently disclosed."

### `2:45 – 3:00` (15s) · Verification, Mainnet Readiness & Close
- **Screen / Visual Cue:** Quick flash of terminal showing `17 passed; 0 failed` (`313.73ms`), `12,381 B` runtime, `MAX_BATCH_SIZE = 7` under Zama's `5M` HCU depth cap + GitHub README + VeilPayVault address card + XYZyrAI logo & links (`github.com/XYZyrAI`, `@XYZyrA0`). Fade cleanly at `3:00`.
- **TTS Note (Emma):** Warm, decisive close.
- **Narration (~40 words):**
  > "VeilPay ships with 17 passing Foundry FHE tests under real HCU caps, a twelve-kilobyte Solidity `0.8.27` vault, MIT licensing, and full reproduction docs. Ready for BNB Mainnet as soon as FHEVM lands. Explore the code and demo below. Thanks for watching."

---

## Word Count & Pacing Check
- **Total narration:** 396 words across 180s (~132 words/minute — comfortable, crisp technical narration pace for `en-US-EmmaMultilingualNeural` with room for UI visual pauses!).
- **Subtitle export:** Generate `.srt` directly from `edge-tts --write-subtitles` and burn/upload as YouTube CC so judges on mute can read every technical detail.
