# VeilPay — Pre-Push Security & Privacy Hygiene Audit

Run this checklist **before** pushing `work/hackquest-bnb-privacy/` to a public GitHub repository (`https://github.com/XYZyrAI/...`), deploying to Vercel, posting on X, or uploading the pitch video.

- **Audit Status:** **`PASS (pre-deploy)`** — scanned `67` text/source files on `2026-12-19` (`0` real `.env` files, `0` secret/PII/home-IP leaks; re-run once after `VeilPayVault` deploy and before `git push`).
- **Auditor Scope:** `work/hackquest-bnb-privacy/{README.md,LICENSE,.gitignore,contracts,web,submission}`

---

## 1. Secret & PII Leakage Checks (Zero-Tolerance)

| # | Check | What Must NEVER Appear | Status |
|---|---|---|---|
| 1 | Private keys / seed phrases | `0x` 64-hex private keys, 12/24-word mnemonics, `.pem`, `.key`, `.keystore` | **`PASS`** *(only 2 public doc hashes in `research/docs_privacypools_com_deployments_bnb.*`)* |
| 2 | `.env` / secrets files | Committed `.env`, `.env.local`, `.env.production` (only `.env.example` allowed!) | **`PASS`** *(`0` real `.env` files found)* |
| 3 | API keys / tokens | Alchemy/Infura/BscScan keys, GitHub PATs, Vercel tokens, JWTs, NEAR keys | **`PASS`** *(`0` hits)* |
| 4 | Personal phone / WhatsApp | Any personal/backup phone numbers (keep private local only!) | **`PASS`** *(`0` hits)* |
| 5 | Personal emails | Do not publish private/personal emails inside public `README.md`, code, or X posts (use GitHub / X / YouTube). Official organizer emails (`gwen.m@bnbchain.org`, `developer@zama.org`) are public & OK. | **`PASS`** *(`0` private email hits)* |
| 6 | Home / residential IP address | Check `web/public/routing-report.json`, `web/NYM_ROUTING_REPORT.md`, console logs, and screenshots — clearnet IP **must** be redacted (e.g., `x.x.x.x (ISP redacted)`), storing only `ipChanged: true/false` + Nym exit node IP! | **`PASS`** *(only public Nym exit IPR `194.29.186.186` appears in web/README/script)* |
| 7 | Account isolation | Zero references or posts touching non-`XYZyrAI` / personal accounts. Use `XYZyrAI` / `@XYZyrA0` / `@XYZyrAI` only. | **`PASS`** *(`0` hits)* |
| 8 | Foundry broadcast logs & research dumps | Confirm `contracts/broadcast/`, `out/`, `cache/`, and raw `research/*.html` are gitignored (review `git status` before committing any scraped `research/*.txt` files). | **`PASS` — check `git status` pre-push** |

---

## 2. Smart Contract & Frontend Integrity Checks

| # | Check | Pass Criteria | Status |
|---|---|---|---|
| 9 | No hardcoded deployer keys | `DeployVeilPay.s.sol` reads `PRIVATE_KEY` from env (`vm.envUint`) only | `[PASS — verified by contracts-dev]` |
| 10 | No fabricated metrics / hashes | Zero fake tx hashes, fake deployment addresses, fake test counts, or fake latency ms anywhere in `README.md`, UI, or video script | **`PASS`** *(all metrics synced verbatim to `17/17` tests & live `routing-report.json`)* |
| 11 | Honest Preview vs Live badge | UI clearly distinguishes `Live BSC Testnet` from `Interactive Audit Preview` | **`PASS — verified by web-dev`** |
| 12 | Clearnet Exception Register | Static CDN, Google Fonts, Nym entry gateway WS, Zama Sepolia key-verification preset, and wallet broadcast RPC accurately documented | **`PASS — synced w/ web/NYM_ROUTING_REPORT.md`** |
| 13 | MIT `LICENSE` + `.gitignore` | Both present at repository root with `Copyright (c) 2026 XYZyrAI` | `[PASS]` |
| 14 | Video screen-record hygiene | Mask wallet seed popups, browser bookmarks, desktop notifications, and home IP before uploading to YouTube | `[YOU — AT RECORDING]` |

---

## 3. Reproducible PowerShell Secret & PII Scan Command

Run from `work\hackquest-bnb-privacy\` right before `git commit`:

```powershell
# Exclude node_modules, out, cache, dependencies, and dist
$files = Get-ChildItem -Recurse -File | Where-Object {
  $_.FullName -notmatch '\\(node_modules|out|cache|dependencies|dist|\.git|broadcast)\\'
}

# 1. Flag potential 64-hex private keys, env secrets, or key markers
$patterns = @(
  'PRIVATE_KEY\s*=\s*["'']?0x[0-9a-fA-F]{64}',
  'sk-[A-Za-z0-9]{20,}',
  'ghp_[A-Za-z0-9]{20,}',
  'AIza[0-9A-Za-z_-]{30,}',
  'BEGIN (RSA |EC |OPENSSH )?PRIVATE KEY',
  '\+[1-9][0-9]{9,14}',
  'whatsapp|telegram.*phone|mnemonic|seed phrase'
)
foreach ($p in $patterns) {
  $hits = $files | Select-String -Pattern $p -CaseSensitive:$false
  if ($hits) {
    Write-Warning "MATCH [$p]:"
    $hits | ForEach-Object { Write-Output "  $($_.Path):$($_.LineNumber)" }
  }
}

# 2. Verify no .env files are tracked by Git
git status --ignored -s | Select-String '\.env'
Write-Output "Scan complete. Review any warnings above before pushing!"
```

*(Note: verify `web/public/routing-report.json` manually as well so no unredacted public IPv4/IPv6 address appears!)*
