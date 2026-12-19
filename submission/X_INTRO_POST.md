# VeilPay — X (Twitter) Intro Post & Launch Thread

- **Posting Account:** `@XYZyrA0` (`https://x.com/XYZyrA0`) — **NEVER** post from personal accounts!
- **Before posting:** Confirm X autocomplete handles for Zama (`@zama` / `@zama_fhe`), Nym (`@nymproject`), and BNB Chain (`@BNBCHAIN`), and replace `[REPO_URL]`, `[DEMO_URL]`, and `[VIDEO_URL]` with verified live links.

---

## Flagship Intro Post (Single Tweet, ≤ 280 chars)

*Copy-paste this exact post for the mandatory HackQuest field `URL of your X post introducing the product`:*

```text
Public onchain payroll leaks every salary—and RPC calls log your IP next to your wallet.

VeilPay fixes both on @BNBCHAIN Testnet:
• Confidential payroll, budget caps & escrow (@zama FHE)
• 3-hop anonymous RPC (@nymproject Mixnet)

Demo: https://veilpay-bnb-xi.vercel.app
#BNBPrivacy
```

> **Character check note:** Target is ~265–273 characters counting X's 23-char `t.co` URL shortening. Check the live X composer counter before hitting Post.

---

## Optional 4-Tweet Launch Thread (Attach Below Flagship Post)

### Tweet 2 / 4 — The Problem (Double Privacy Leak)
```text
1/ Most "private" payment apps still leak twice:

• Onchain: BEP-20 payroll exposes salaries & runway forever. Even `if (amt > cap) revert()` leaks your budget ceiling.
• Offchain: RPC calls tie your IP to your wallet & timing.

VeilPay closes both.
```

### Tweet 3 / 4 — On-Chain FHE + Selective Disclosure
```text
2/ Onchain — Zama FHEVM + ERC-7984 cUSDCMock (BSC Testnet 97):

• Treasury, caps, salaries & escrows stay `euint64` ciphertexts
• Branchless `FHE.select` zeroes over-cap pay (no revert leak)
• Employees share single-run proofs; auditors see totals only
```

### Tweet 4 / 4 — Nym Mixnet + Open-Source Links
```text
3/ Network — @nymproject mix-fetch (3-hop Sphinx, E2E TLS) + strict fail-closed guard & clearnet exception register.

Code: https://github.com/XYZyrAI/veilpay-bnb
Pitch: https://youtu.be/yfZOXZ-9ahM
Vault: 0x2511Bc07c7A6BC582E0afDd54029BCa8e945007C

Built for HackQuest BNB Privacy · @XYZyrA0
```

> **Note:** Check every tweet in the X composer before posting once real URLs are pasted (X counts each URL as 23 chars via `t.co`, and an EVM address as 42 chars).

---

## Visual Attachment Recommendation
- Attach 1 crisp screenshot (1280×720) of the **VeilPay Confidentiality Matrix** OR a short 15–20s clip showing the **Branchless Cap Check + Nym Mixnet toggle**, stamped subtly with `xyzyrai-watermark.png`.
- After posting, copy the flagship tweet URL (`https://x.com/XYZyrA0/status/...`) into HackQuest's `URL of your X post introducing the product` field.
