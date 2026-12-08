# Quick Import in the ERP side menu, better UI — XL Plan

> Managed by `/vibe`. This file is the single spec and progress tracker. Execute with `superpowers:executing-plans`. Update the markers and Progress block on every state change.

## Progress
| Status | Wave | Done | Last updated | Next action |
|---|---|---|---|---|
| Done | 4 | 11/11 | 2026-12-08 | Owner tries it; commit if asked |

Status values: `Draft – requirement` → `Draft – plan` → `Executing` → `Done` | `Done – partial` | `Blocked`
Markers: `[ ]` pending · `[~]` in progress · `[x]` done (+evidence) · `[!]` blocked (+reason) · `[-]` dropped

## 1. Requirement
- **Goal:** Owner request: "it should appear in side menu and improve UI a little better". Quick Import opens from the ERP side menu, inside the ERP, and is easier to read and use.
- **Deliverables:**
  - "Quick Import" entry in the ERP side menu, directly under Home. One click shows the import screen with the side menu still visible.
  - Product rows: photo, name, SKU, current stock, last import price (pre-filled, editable), − / + qty buttons.
  - Save bar that stays visible: product count, piece count, Prepaid / Debt, total, Save.
  - Money overview: total owed per currency, unpaid list with Mark paid, last 5 imports.
  - ERP-style dialogs for new supplier and payment instead of browser prompt boxes.
  - The old `/quick-import` link keeps working.
- **Constraints:** Stock ERPNext v15 image, no custom app or image rebuild. Same save behaviour and money rules as now (one submitted Purchase Invoice; one payable currency per supplier). UZS + USD. Usable on a phone. English labels. Tests run on a throwaway ERP copy, never by saving test purchases on live.
- **Non-goals:** new accounting features, editing or cancelling from the screen (use the ERP document), selling screens, translation, changes to zanko.uz.
- **Assumptions:** The owner works in the ERP as Administrator (latest logins). A Workspace with a Custom HTML Block gives an in-menu screen (checked in frappe code: the block's HTML, style and script run inside the desk). `/quick-import` may redirect to the new screen.
- **Open questions:** none. Owner answered "ok" to the sketch on 2026-12-08.

## 2. Acceptance
| ID | Criterion (verifiable) | Mode (auto/manual) | Check |
|---|---|---|---|
| A1 | Side menu shows "Quick Import" under Home; one click shows the screen with the menu visible; survives reload and leaving and returning | auto | browser test on the ERP copy |
| A2 | UZS and USD × Prepaid and Debt save one invoice each; stock and ledger correct; double click saves once | auto | browser test + ledger check on the copy |
| A3 | Excel upload, serial items, unknown SKU and server refusal behave as today | auto | browser test on the copy |
| A4 | Rows show current stock and last import price; price is pre-filled in the chosen currency or left empty | auto | browser test on the copy |
| A5 | Owed totals per currency and last 5 imports match the ledger; part and full payment work | auto | browser test + ledger check |
| A6 | Phone width 390px: no sideways scroll, Save reachable | auto | browser test + screenshot |
| A7 | `/quick-import` leads to the screen; logged-out visitors get login | auto | `curl` + browser test |
| A8 | Pure rules stay covered | auto | `node --test scripts/erp/quick-import/logic.check.mjs` |

Manual spot checks: owner opens the side menu entry and does one real one-product import.

## 3. Anti-drift
- **Primary objective:** the owner reaches the import screen from the side menu and finds it nicer and faster to use.
- **Proxy signals (not success by themselves):** unit tests passing; the installer finishing; a menu entry that only opens a link.
- **Intended scope:** `scripts/erp/quick-import/` and what its installer creates on the ERP (workspace, custom block, redirect).
- **Completion target:** full delivery, installed on the live ERP.

## 4. Modules and skill map
| Module | Outcome | Skill / agent (role) | Write scope (in `scripts/erp/quick-import/`) | Depends on |
|---|---|---|---|---|
| M1 Rules | Last price, qty steps, counts, owed totals | `superpowers:test-driven-development` (owner) | `logic.js`, `logic.check.mjs` | – |
| M2 Screen | New UI that runs inside the ERP | agent_direct (owner) | `page.html`, `page.js`, `page.css` | M1 |
| M3 Menu | Side menu entry, block, old link redirect | agent_direct (owner) | `install.py` | M2 |
| M4 Prove and ship | Tested on a copy, reviewed, live | `code-reviewer` + `superpowers:verification-before-completion` (verifier) | scratchpad, live ERP | M3 |

Gaps (no fitting skill): none

Waves (one unit each, because every module depends on the one before): M1 → M2 → M3 → M4

## 5. Tasks

**Global constraints:** all of section 1. Company `Zanko`, warehouse `Stores - Z`, cash `Cash - Z`. No change to `QI.invoice`, `QI.account` or `QI.validate` behaviour.

**Review focus**
- Currency switched after prices were pre-filled: a UZS number must never be saved as USD (M1 test, M4 browser).
- Leaving the menu entry and coming back: one screen, one set of handlers, one invoice per Save (M4 browser).
- File upload: prices come from the file, never replaced by pre-fill (M4 browser).
- A user without purchase roles (cashier) does not see the menu entry (M4 browser).
- Product with no stock or no purchase history: shows 0 and an empty price, no "NaN" (M1 test, M4 browser).

### M1 — Rules (wave 1)
Interfaces added to `globalThis.QI`:
`lastPrices(rows:{item_code,currency,rate}[] newestFirst) -> Map<"code|currency",rate>` ·
`suggest(map, code, currency) -> number|NaN` ·
`reprice(lines, map, currency) -> void` (only lines with `auto:true`) ·
`step(qty, delta) -> integer >= 1` ·
`counts(lines) -> {products, pieces}` ·
`owed(debts:{outstanding_amount,party_account_currency}[]) -> {currency,total}[]` (UZS first)
- [x] 1.1 Failing tests: newest price wins per currency; `suggest` is NaN for another currency or unknown code; `reprice` changes auto lines and leaves typed ones; `step(NaN,1)=1`, `step(1,-1)=1`, `step(5,1)=6`; `counts` ignores invalid qty; `owed` sums to 2 decimals per currency — verify: `node --test logic.check.mjs` fails — evidence: 5 new tests failed, 6 old passed
- [x] 1.2 Implement — verify: `node --test logic.check.mjs` passes — evidence: 11 pass, 0 fail

### M2 — Screen (wave 2)
`page.js` becomes `function startQuickImport(root)` where `root` is the block's shadow root: all lookups through `root`, no `document.getElementById`, safe to run again on each visit. Keep the existing `fetch` call helper.
- [x] 2.1 Markup and styles: header with "All purchases"; supplier + "+", UZS|USD switch, rate; product card; sticky save bar (counts, Prepaid|Debt, total, Save); owed totals + unpaid list; last 5 imports; phone layout at 640px — verify: `node --check page.js` — evidence: node --check ok, browser run on copy
- [x] 2.2 Data: stock from `Bin` (Stores - Z); last prices from submitted `Purchase Invoice` child rows, newest first; `Item.last_purchase_rate` shown as "last: N UZS" hint; typing a price sets `auto:false`; currency switch calls `QI.reprice`; reload stock and prices after Save — verify: `node --check page.js` — evidence: node --check ok, browser run on copy
- [x] 2.3 − / + buttons; `frappe.ui.Dialog` for new supplier and payment (amount, plus rate for USD debts) — verify: `node --check page.js`, no `prompt(` left (`grep -c "prompt(" page.js` = 0) — evidence: node --check ok, browser run on copy

### M3 — Menu (wave 3)
- [x] 3.1 `install.py`: Custom HTML Block `Quick Import` (html `<div id="qi"></div>`; script = markup + `logic.js` + `page.js` + `startQuickImport(root_element)`; style = `page.css`) — verify: installer on the copy, run twice, no error — evidence: installer run twice, side menu entry opens screen
- [x] 3.2 `install.py`: public Workspace `Quick Import`, `sequence_id` 1.5, roles System Manager / Accounts Manager (see Revisions), holding that block; Home shortcut points to `/app/quick-import`; Web Page `quick-import` becomes a redirect there — verify: same run, then `/app/quick-import` opens on the copy — evidence: installer run twice, side menu entry opens screen

### M4 — Prove and ship (wave 4)
- [x] 4.1 Throwaway ERP copy from a fresh live backup, webhooks off; browser tests for A1–A7 and the review focus; ledger check; desktop and phone screenshots looked at — verify: script output + screenshots — evidence: 44/44 checks ok as Administrator and as sardor.h on the copy; ledger balanced; screenshots viewed
- [x] 4.2 `code-reviewer` agent on the diff; fix real findings and rerun 4.1 — verify: findings and fixes listed here — evidence: 10 findings; fixed 1 (ask before saving other-currency prices), 2 (installer copy), 3 (box prices), 4 (saved message first), 5 (dialog at once), 6 (roles), 8 (rollback), 10 (early lines); left 7 (leaving mid-save hides the result), 9 (returns/advances not netted)
- [x] 4.3 Live backup, install, check menu entry, block contents match the repo, redirect, thumbnails; remove the copy — verify: command output — evidence: backup in /home/nick/ERP/backups/pre-quick-import-ui-20261208; live sidebar Home, Quick Import; block matches repo; redirect ok; copy removed
- [x] 4.4 Send the owner screenshots; update memory; commit only if asked — verify: files sent — evidence: screenshots sent; memory updated; not committed

## 6. Verification
- `node --test scripts/erp/quick-import/logic.check.mjs`
- Browser tests and ledger check on the throwaway copy (A1–A7)
- Live: block script equals repo build; `curl -sI https://erp2.zanko.uz/quick-import`

## 7. Rollback
Code: `git checkout ebee38e -- scripts/erp/quick-import`, then rerun `install.py` (restores the old page), delete the Workspace and Custom HTML Block `Quick Import`, and set the Home shortcut URL back to `/quick-import`. Data: no schema or accounting change; live backup taken in 4.3. Leave `docs/plans/2026-12-08-admin-upgrades-xl.md` untouched.

## Blockers
| Task | Reason | Question / needed | Since |
|---|---|---|---|

## Revisions
- 2026-12-08: requirements approved by owner ("ok").
- 2026-12-08: plan approved by owner ("ok").
- 2026-12-08 (after review): menu roles changed from purchasing to System Manager + Accounts Manager, because purchase-only roles cannot save; Save now asks before saving prices entered under the other currency. To be told to the owner.

## Result
Delivered: side menu entry and new screen, live. · Checks run: 13/13 rule tests; 44/44 browser checks on a copy; ledger check; live install check. · Gaps: not clicked through on live (no login used); review items 7 and 9. · Follow-ups: owner's first real import; commit and push.

## Handoff
Done and live. Changes in scripts/erp/quick-import are uncommitted (last commit ebee38e is the old page). Reinstall with the steps at the top of install.py.
