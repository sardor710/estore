# Telegram sign-up: ask the name, keep username and chat ID — XL Plan

> Managed by `/vibe`. This file is the single spec and progress tracker. Execute with `superpowers:executing-plans`. Update the markers and Progress block on every state change.

## Progress
| Status | Wave | Done | Last updated | Next action |
|---|---|---|---|---|
| Done | 4 | 14/14 | 2026-12-08 | Deployed and pushed; owner does one real sign-up |

Status values: `Draft – requirement` → `Draft – plan` → `Executing` → `Done` | `Done – partial` | `Blocked`
Markers: `[ ]` pending · `[~]` in progress · `[x]` done (+evidence) · `[!]` blocked (+reason) · `[-]` dropped

## 1. Requirement

Owner's request (2026-12-08): "while registering new user via telegram it should ask their name and save their username and chatid also and i have to be able to see those data in user settings in admin but user himself does not see".

`[owner]` = chosen by the owner. `[call]` = my decision, open to correction.

### Today
- The customer shares their phone in the bot; the name is copied from their Telegram profile without asking.
- Chat ID is saved (`Customer.telegramChatId`) but shown nowhere in the admin.
- @username is not saved. The privacy page already lists it as collected.

### Deliverables
**R1. Ask the name**
- [owner] Only new sign-ups are asked; existing accounts are not interrupted.
- [call] "New" = this link creates the account (including an order-only client signing up for the first time, a re-signup after account deletion) or moves a number to a different Telegram account.
- [call] The bot asks right after the phone is accepted, in uz/ru/en, with one button holding their Telegram name so a single tap answers.
- [call] Website sign-in: the sign-in code buttons follow the answer.
- [call] Mini App (phone shared at checkout): the question arrives in the bot chat; checkout does not wait for it.
- [call] Until answered, the account keeps the Telegram profile name. The answer is accepted for 24 hours; after that, typed text is ignored as a name.
- [call] A valid name is 2–100 characters (the profile page's rule). Commands (`/help` …) are still commands, not names; an invalid answer is asked again.

**R2. Save @username and chat ID**
- [call] Username is saved at sign-up and refreshed whenever that customer messages the bot, presses a bot button or opens the Mini App (removed there → removed here).
- [call] It is cleared with the Telegram link (account deletion, number moved or changed).
- Existing customers get a username at their next interaction; it cannot be filled in before.

**R3. Admin sees them**
- [call] "User settings in admin" = the customer's page under **Admin → Clients** (not **Users**, which is staff). It shows name, @username (link to `t.me/<username>`) and chat ID. Anyone with Clients access sees them.

**R4. Customer does not see them**
- Username and chat ID appear in no storefront page, account page, Mini App screen, bot message or public API response.
- [call] The name stays visible and editable in the customer's own profile, as today.

### Approaches
| Option | Trade-off | |
|---|---|---|
| A: two new columns on `Customer` (username, "name asked at") and one extra step in the existing bot handler | Small additive migration; fits the current flow | **chosen** (my call: the only one without a new moving part) |
| B: a separate bot conversation-state table | More general, for one question | rejected |
| C: ask the name in a Mini App / website form instead | The owner asked for it during Telegram registration | rejected |

### Constraints
- Live service in `/home/nick/zanko`: work in a separate worktree, test on a copy of the database, no real bot token (tests use a fake Telegram). Deploy needs separate owner approval.
- Existing sign-in security rules (own contact only, code pick, cooldown) stay unchanged.
- Read the Next.js docs in `node_modules/next/dist/docs/` before Next code (`AGENTS.md`).

### Non-goals
- Asking existing customers; username/chat ID in the client list, search or CSV export; editing them in the admin; collecting anything else.

### Assumptions
- The username and chat ID are the data to hide from the customer; their own name is not secret from them.

### Open questions
- None.

## 2. Acceptance
| ID | Criterion (verifiable) | Mode | Check |
|---|---|---|---|
| A1 | New sign-up (website and Mini App paths) is asked once; the typed or tapped name is saved; website sign-in then completes | auto | bot handler tests |
| A2 | An existing account is not asked and its name is unchanged | auto | tests |
| A3 | Username and chat ID saved, refreshed, and cleared with the link | auto | tests |
| A4 | Client page shows name, @username link and chat ID | manual | browser on preview |
| A5 | No customer-facing page or API response contains username or chat ID | auto | tests + search of the code |
| A6 | All tests pass, build succeeds, migration keeps all rows on a database copy | auto | `npm test && npm run build`, row counts |

Manual spot check after deploy: sign up with a real Telegram account that has no shop account (the real bot cannot be exercised before deploy).

## 3. Anti-drift
- **Primary objective:** a new Telegram customer is asked their name, and the owner sees name, username and chat ID in the admin.
- **Proxy signals (not success by themselves):** tests on a fake Telegram pass; columns exist but are empty on the page.
- **Intended scope:** R1–R4 only.
- **Completion target:** full delivery on a branch, verified; deploy after approval.

---

## 4. Modules and skill map

**Goal:** R1–R4 on branch `feat/telegram-signup-name` from `main`, verified.
**Architecture:** two nullable columns on `Customer`; the existing bot handler gains one step; the client page gains one block.
**Tech:** Next.js 16, Prisma 7 + SQLite, vitest with the fake Bot API in `tests/lib/telegram-bot.test.ts`. No new dependencies.

### Global constraints
- Worktree `/home/nick/zanko-wt/telegram-signup-name`; never edit, build or migrate in `/home/nick/zanko` (only this plan file).
- Preview uses a database copy and no real bot token, ERP, Octo or AI keys.
- Bot text is plain (no parse_mode), in uz, ru and en.
- `AccountCustomer` and every customer-facing response stay free of username and chat ID.
- Commit per task; no push, merge or deploy without approval.

| Module | Outcome | Skill / agent (role) | Write scope | Depends on |
|---|---|---|---|---|
| M1 | Data saved and cleared correctly | `superpowers:test-driven-development` (owner) | `prisma/`, `src/lib/account/`, `src/lib/tg/`, `src/app/api/tg/session/` | – |
| M2 | Bot asks the name | `superpowers:test-driven-development` (owner) | `src/lib/telegram-bot/` | M1 |
| M3 | Admin shows the data | agent_direct (owner) | `src/lib/customers.ts`, `src/app/admin/(panel)/clients/[id]/` | M1 |
| M4 | Verified and reviewed | `superpowers:verification-before-completion`, `code-reviewer` (verifier) | – | M1–M3 |

Gaps: the real Telegram bot cannot be exercised before deploy.
Waves (serial; the units are small): 1 M1 · 2 M2 · 3 M3 · 4 M4.

## 5. Tasks

### M1 — Data (wave 1)
- [x] **M1.1 Schema.** `Customer.telegramUsername String?`, `Customer.nameAskedAt DateTime?` (non-null = the bot is waiting for the name). Migration `20261208120000_telegram_signup_name`, plain `ALTER TABLE ADD COLUMN`. — verify: `npx prisma migrate diff` empty; row counts unchanged on a database copy. — done: migrate diff empty; copy of live DB 7 customers before and after
- [x] **M1.2 Linking.** `src/lib/account/login.ts`: `ContactInput.username?: string`; `linkTelegramContact` and `linkTelegramContactDirect` return `'ok_new'` instead of `'ok'` when R1's "new" applies (row created, account first created, or number moved from another Telegram user), setting `nameAskedAt = now`. Export `cleanUsername(v: unknown): string | null` (`^[A-Za-z0-9_]{3,32}$`). Releasing a link (`linkPhoneTx` old row) and `deleteAccount` clear both columns; `updateProfile` clears `nameAskedAt`. — done: signup-name tests; Ruling: onNewAccount callback instead of an ok_new return value (keeps sign-in tests unchanged)
  Tests (`tests/lib/account-domain.test.ts`): new row, order-only client and moved number → `ok_new`, username stored; same user sharing again → `ok`, `nameAskedAt` untouched; release, delete and profile save clear as stated; invalid username stored as null. Update existing `'ok'` expectations only where the case is new by R1.
- [x] **M1.3 Mini App username.** `verifyInitData` returns `username: string | null`; `POST /api/tg/session` writes it to the linked account when it differs. — done: tg-session tests
  Tests (`tests/api/tg-session.test.ts`): saved, changed, removed; guest launch writes nothing; response body unchanged.
- [x] **M1.4 Commit.** — verify: `npx vitest run tests/lib/account-domain tests/lib/account-auth tests/api/tg-session tests/api/account-api tests/lib/tg-init-data` — done: 168 account/tg tests pass, committed

### M2 — Bot (wave 2)
- [x] **M2.1 Copy.** `messages.ts`: `askName`, `nameInvalid`, `nameSaved(name)` in uz/ru/en. — done: three languages tested
- [x] **M2.2 Ask.** `handler.ts`: after `ok_new`, website path: `phoneReceived`, then `askName` (no code buttons yet); Mini App path: `phoneLinked`, shop button, then `askName`. `askName` carries a one-button reply keyboard with the Telegram name when it is 2–100 characters, else removes the keyboard. — done: bot tests (website and Mini App)
- [x] **M2.3 Answer.** `NAME_WINDOW_MS = 24h`. A text not starting with `/` from an account with `nameAskedAt` inside the window: valid (2–100 after the existing name cleaning) → save, clear `nameAskedAt` (conditional update so a repeat delivery does nothing), `nameSaved` with keyboard removed, then the code buttons if a sign-in is open, `requestExpired` if it ran out; invalid → `nameInvalid`, still waiting. Outside the window → today's welcome reply. — done: bot tests (commands, lengths, 24h, repeat, expired sign-in)
- [x] **M2.4 Username refresh.** Every private message or button press from a linked account writes a changed or removed username. — done: bot tests (username refresh, never shown)
  Tests (`tests/lib/telegram-bot.test.ts`; `signInUpToPrompt` answers the name): website new sign-up asks, no buttons before the answer, typed and tapped name saved, sign-in completes; existing account not asked; Mini App path; `/help` while waiting stays a command; 1 and 101 characters re-asked; after 24h ignored; repeated delivery; answer after sign-in expiry; all three languages have the strings; username refresh and removal; no sent text or button contains the username or chat ID.
- [x] **M2.5 Commit.** — verify: `npx vitest run tests/lib/telegram-bot tests/lib/account` — done: full suite pass, committed

### M3 — Admin (wave 3)
- [x] **M3.1** `getCustomer` returns `telegram: { username: string | null; chatId: string | null }` (list rows and CSV unchanged). Client page: for accounts, a "Telegram" block with name, @username linking `https://t.me/<username>` (or "no username"), chat ID. — test (`tests/lib/customers.test.ts`): detail carries both; `listCustomers` rows and CSV do not; `customerFromToken` result has neither. — done: customers test; all uses of the two fields are server-side
- [x] **M3.2** Browser check on preview (desktop and phone); commit. — done: browser desktop and phone on a DB copy, committed

### M4 — Verify and review (wave 4)
- [x] **M4.1** `npm test && npm run build`; migration counts on a fresh database copy. — done: 75 files / 1104 tests pass, build ok, DB copy 7 customers before and after
- [x] **M4.2** One fresh `code-reviewer` over the branch; fix Critical/Important with a failing test first; rerun M4.1. — done: fresh reviewer: 0 Critical, 1 Important plus minor 4B and 6 fixed with failing tests first
- [x] **M4.3** Merge current `main` into the branch, rerun, report, ask for deploy approval. — done: main unchanged since branch point; 75 files / 1109 tests pass, build ok; deploy approval requested

### Review focus (each has a test above)
1. A customer who ignores the question and types something hours later → renamed only within 24h.
2. A command or a repeated Telegram delivery while waiting → never becomes the name.
3. Website sign-in that expires while the name is being typed → clear "start again", no dead end.
4. Number moved to another person → their old username goes, the new person is asked.
5. Existing customers → never asked.

## 6. Verification
`npm test` · `npm run build` · migration row counts · client page in the browser · after deploy: one real sign-up by the owner.

## 7. Rollback
Nothing live changes until deploy. At deploy: back up `zanko.db` and `.next`; the migration only adds two columns, so the previous commit runs on the migrated database.

## Blockers
| Task | Reason | Question / needed | Since |
|---|---|---|---|

## Revisions
- Ruling: a name is letters (any script), spaces, apostrophes, hyphens and dots, 2–100: stricter than the approved "2–100 characters", so questions, codes and links are not saved. Cost if wrong: an unusual real name is asked again.
- Ruling: a plain word ("rahmat") typed within 24 h of an unanswered question is still saved as the name (the 24 h rule is approved). Cost: a wrong name, editable by the customer.
- Ruling: "new sign-up" is signalled by onNewAccount, not a new return value.
- Ruling: real Telegram redelivery/ordering and SQLite contention (reviewer declined) are untested; writes are small and rare. Cost if wrong: a dropped message.
- Ruling: uz/ru wording not independently checked; shown to the owner. Admin visuals checked by screenshot.
- Ruling: a moved number still carries its orders and addresses to the new Telegram user (existing behaviour, out of scope).
- 2026-12-08: plan approved.
- 2026-12-08: requirement approved. Clarification found while planning: a returning order-only client keeps the name from their order (not the Telegram name) until they answer.

## Result
Delivered: R1–R4 on branch feat/telegram-signup-name (worktree /home/nick/zanko-wt/telegram-signup-name). Deployed to zanko.uz 2026-12-08 16:52 (owner approved): main at 0de7c91, pushed to GitHub.
Checks: 75 files / 1109 tests; build; migration on a copy of the live database (7 customers before and after); client page on desktop and phone.
Gaps: the real bot is untested until deploy.
Deferred minors:
- Username refresh writes by row id without re-checking the link (narrow race with deletion/relink).
- Name save does not re-check the owner (narrow relink race).
- A repeated contact share shows the code buttons while the question stays open.
- While waiting, stickers or /start do not repeat the question.
- Tests do not cover the conditional-update race, relink through the handler, or non-text while waiting.
- "Request expired" has no website link; names of invisible letters are possible.

## Handoff
Live since 2026-12-08 16:52 (main 0de7c91, pushed). After deploy: pages 200, webhook healthy (0 pending, no error), row counts unchanged. Open: owner's real sign-up test.
Rollback: reset the live checkout to e6f32c7, npx prisma generate, restore .next from zanko-data/backups/next-build-pre-tg-name-2026-12-08-1652, restart; the database can stay (backup zanko-pre-tg-name-2026-12-08-1652.db).
