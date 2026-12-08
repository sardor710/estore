# Admin Upgrades (Rich Text, Products Catalog, Categories, Homepage) — XL Plan

> Managed by `/vibe`. This file is the single spec and progress tracker. Execute with `superpowers:executing-plans`. Update the markers and Progress block on every state change.

## Progress
| Status | Wave | Done | Last updated | Next action |
|---|---|---|---|---|
| Done | 5 | 20/20 | 2026-12-08 | Deployed and pushed |

Status values: `Draft – requirement` → `Draft – plan` → `Executing` → `Done` | `Done – partial` | `Blocked`
Markers: `[ ]` pending · `[~]` in progress · `[x]` done (+evidence) · `[!]` blocked (+reason) · `[-]` dropped

## 1. Requirement

### Owner's request (2026-12-08)
1. CKEditor 5 for all body-text writing (blogs, product overviews, …).
2. Products page that works like the Garmin shop admin (`/home/nick/GRMN`, `CatalogScreen`) — same functions, not its design. SKUs grouped under one product, with brand and categories shown.
3. Easier view for adding categories and subcategories and attaching them to products.
4. Replace "Banners" with a "Homepage" screen: banners, shown categories, top-products carousel, discounts carousel.

### Goal
The shop team can write content, find and manage products, organise categories and arrange the homepage without developer help.

### What exists today (recon 2026-12-08)
- CKEditor 5 (`RichTextEditor`, `L10nRichField`) already edits blog content and product Description. Overview section text and FAQ answers are plain textareas (`ContentEditor.tsx`); 59 of 62 products have sections. The storefront prints them as plain text (`DetailedProduct.tsx`, `OverviewBanner.tsx`).
- Products list: one row per product with all variants stacked, flat category filter, brand · category line, inline price/stock, bulk actions, CSV export. No "add product" (only Anker import or duplicate).
- Categories: a flat stack of forms; no tree, no delete. A product has exactly one category (`Product.categoryId`).
- Homepage: banners (own admin page), all top categories, new arrivals, sale (automatic, 4 items). Only banners are configurable.
- Data: 62 products, 180 SKUs, 13 categories (4 sub), 6 brands. No discounted products today.

### Deliverables and decisions
`[owner]` = chosen by the owner. `[call]` = my decision, open to correction.

**R1. Rich text**
- CKEditor 5 on overview section text and FAQ answers, per language. Blog and Description already have it.
- [call] Old plain-text values display exactly as today (text sections and FAQ keep line breaks; overview banners keep collapsing them); nothing is bulk-rewritten. HTML is sanitized on the server. Translation keeps the markup. SEO/structured data get stripped text. Re-importing from Anker must not break or double-escape either format.
- [call] Re-import never overwrites or drops a section or FAQ answer that carries admin formatting.
- [call] "Simple" layout product pages show no sections or FAQ today; the editor says so on the Content tab. Storefront layout is unchanged.
- [call] Short fields stay plain: titles, headings, spec values, banner text, customer messages (Telegram).

**R2. Products page**
- "Grouped" view (one collapsed row per product; expand for SKUs) and "All SKUs" view (one row per SKU); the choice is remembered.
- Each product shows brand and categories (main path "Parent › Sub", plus extras).
- Search by title or SKU; filters: brand, category (tree, includes subcategories and extras), status, stock; the existing price, promotion and incomplete filters, bulk actions and CSV export stay.
- SKU quick-edit panel: price, old price, stock, photo, colour; link to the full editor. ERP-linked SKUs: price and stock read-only; old price stays editable (ERP does not manage it).
- "Add product": title, brand, main category, first SKU → draft, opens the editor. [call] SKUs are added/edited in the full editor as today.
- [call] The existing delete protections apply (nothing in an open order can be removed).
- [call] No "Archive" state (Unpublish already hides a product). Delete product and delete SKU are available from the list.

**R3. Categories**
- Tree view with product counts; "Add category" and "Add subcategory" in place; rename in three languages; move under another parent; reorder; delete only when it has no products and no subcategories.
- [owner] One **main** category per product plus optional **extra** categories.
- Attach from both sides: product editor (main picker with paths + extra checkboxes) and category screen (list its products, add or remove them).
- [call] Main category drives layout, breadcrumb, related products, ERP item group and **category promotions**. Extra categories only add the product to those category listings. Category product counts and filters include extras.
- [call] Two levels only (category › subcategory), which is all the storefront menus show.
- [call] ERP item group is set when a SKU is first sent to ERP, as today; later category changes do not move ERP items. The plan must verify that a new subcategory cannot block the ERP sync.
- [call] "Template SIMPLE/DETAILED" is renamed to a plain label with a one-line explanation.

**R4. Homepage**
- "Homepage" replaces "Banners" in the admin menu (old URLs redirect).
- Sections: Banners, Categories, Top products, Discounts, New arrivals. Each can be shown/hidden and reordered; headings editable in uz/ru/en (empty = current built-in text).
- Banners: same abilities as today (add, edit, schedule, order).
- Categories: choose which (any level) and in what order. [call] Until chosen, all top categories show, as now.
- [owner delegated, my pick] Top products: hand-picked and ordered, shown as a carousel. Unpublished picks are skipped; empty = hidden.
- [owner delegated, my pick] Discounts: carousel filled automatically from everything on sale, with optional pinned products first (only while they are on sale); empty = hidden.
- [call] Sections look like the current storefront; carousels use the existing product card, swipe on phones, arrows on desktop.

### Approaches considered
| Question | Options | Chosen |
|---|---|---|
| Build | A: extend current screens and server code · B: port GRMN's admin code (different database and data model — a rewrite) · C: add an admin framework (new look and dependency) | **A** |
| Product categories | one only · main + extras · fully many-to-many | **main + extras** (owner); one additive table, ERP/pricing untouched |
| Homepage config | JSON in the existing `Setting` table · new section tables | **JSON setting**; no migration, one fixed set of sections |
| Top products | manual · by sales · mixed | **manual**; too few orders for sales ranking |

### Constraints
- On 2026-12-08 13:58 the live checkout gained uncommitted logo/branding and bot-message work that is not part of this task (`messages/*.json`, `Navbar.tsx`, `Footer.tsx`, `telegram-bot/messages.ts` + test, `brand/`, `public/`, app icons). Never touch it; it must be committed by its author before deploy so it can be merged in.
- `/home/nick/zanko` is the live service. Work on a branch in a separate worktree; test on a copy of `zanko.db`; no build or migration in the live checkout until the owner approves deploy. Back up the database before migrating.
- ERPNext stays the master of stock and price for linked SKUs. A new SKU is pushed to ERP automatically by the existing sync, so tests must run with ERP disabled.
- Read the Next.js docs in `node_modules/next/dist/docs/` before writing code (`AGENTS.md`).
- Existing roles apply: products/categories need `catalog`, homepage needs `banners`. Changes are logged in Activity.
- Admin UI stays English; storefront text works in uz/ru/en.

### Non-goals
- Copying the Garmin design; menu builder, series or promo pictures from GRMN.
- Custom homepage sections, manual cards/tiles, drag-and-drop (up/down buttons are enough).
- New storefront design; changes to orders, payments, ERP sync logic (except holding hand-added drafts until publish).

### Assumptions
- "garmin.kz like" means the admin of our Garmin shop (`/home/nick/GRMN`).
- Deploy to zanko.uz is a separate, explicit owner approval.

### Open questions
- None. Q1 resolved (owner, 2026-12-08): a product added by hand is sent to ERP **when it is published** (small change to the sync).

## 2. Acceptance
| ID | Criterion (verifiable) | Mode | Check |
|---|---|---|---|
| A1 | Existing tests and new tests pass; production build succeeds | auto | `npm test && npm run build` |
| A2 | Formatting typed in a section and FAQ answer shows on the product page; scripts are stripped; old plain text looks unchanged | auto + manual | tests + screenshots |
| A3 | Grouped and All SKUs views, each filter, quick edit and Add product work; ERP-linked fields cannot be changed | auto + manual | tests + browser |
| A4 | Create category and subcategory, move, reorder, delete empty one; non-empty delete refused | auto + manual | tests + browser |
| A5 | A product with an extra category appears in both listings; price and breadcrumb follow the main one | auto | tests |
| A6 | Every homepage setting changes the storefront in all 3 languages; with no configuration the homepage matches today's content, plus empty carousels hidden | auto + manual | tests + screenshots |
| A7 | Migration on a copy of the live database keeps all products and categories | auto | row counts before/after |

Manual spot checks: admin and storefront at desktop and phone width, with the headless browser.

## 3. Anti-drift
- **Primary objective:** the owner can manage content, products, categories and homepage in the admin and see it correctly on the store.
- **Proxy signals (not success by themselves):** build passes; screens render; CKEditor appears but output is not shown formatted.
- **Intended scope:** R1–R4 only.
- **Completion target:** full delivery on a branch, verified; deploy after owner approval.

---

## 4. Implementation plan, modules and skill map

**Goal:** R1–R4 above on branch `feat/admin-upgrades`, verified; deploy is a separate approval.
**Architecture:** extend the existing server libs and admin screens. One additive migration (`ProductCategory`, `Product.erpHold`); homepage config is JSON in `Setting` key `homepage`.
**Tech stack:** Next.js 16 App Router, Prisma 7 + SQLite, next-intl, CKEditor 5 (installed), Tailwind 4, vitest. No new dependencies.
**Spec:** sections 1–3 of this file.

### Global constraints
- Worktree `/home/nick/zanko-wt/admin-upgrades`. Never edit, build or migrate in `/home/nick/zanko` (live). Only this plan file is written there.
- Preview/test env: copy of the database, own `UPLOADS_DIR`, **no** ERP, Telegram, Octo or AI keys. Never copy the live `.env`.
- Read the matching guide in `node_modules/next/dist/docs/` before writing Next code (`AGENTS.md`).
- Server actions re-check permission (`catalog` or `banners`), log to Activity, refresh the storefront (as in `app/admin/actions*.ts`).
- Admin copy English; storefront strings in `messages/{uz,ru,en}.json`.
- ERP-linked SKUs: SKU, price and stock are never written by the store.
- Commit on the feature branch after each task; no push.

### Review focus (each has a test in its task)
1. Text typed in a section, then sections reordered or removed → each editor shows its own text (M1.2).
2. Legacy plain text containing `<` or `&` (`"charges in <2 h & more"`) → shown literally, unchanged after save (M1.1).
3. Hand-added draft → not sent to ERP; publishing releases it; Anker imports behave as before (M3.1).
4. Homepage config naming a deleted/unpublished product or deleted category → silently skipped, page renders (M4.1).
5. Extra category equal to the main one, or a category deleted while an editor is open → deduplicated / clear error (M2.1).

### Modules
| Module | Outcome | Skill / agent (role) | Write scope | Depends on |
|---|---|---|---|---|
| M0 | Worktree, safe env, migration | `superpowers:using-git-worktrees` (owner) | `prisma/`, worktree | – |
| M1 | Rich overview text and FAQ | `superpowers:test-driven-development` (owner) | rich-text lib, ContentEditor, catalog detail, translate, importer | M0 |
| M2 | Category tree, extras, attach | `superpowers:test-driven-development` (owner) | categories lib/UI, catalog listing, product editor, erp groups | M0, M1, M4 |
| M3 | Products page | `superpowers:test-driven-development` (owner) | product list/table, drawer, add product, erp hold | M2 |
| M4 | Homepage manager | `superpowers:test-driven-development` (owner) | `lib/homepage.ts`, admin/homepage, store home | M0 |
| M5 | Verify and review | `code-reviewer` (verifier), `superpowers:verification-before-completion` | fixes only | M1–M4 |

Gaps (no fitting skill): none.

Waves: **1:** M0 · **2:** M1, M4 · **3:** M2 · **4:** M3 · **5:** M5.
Execution (recommended): native, one module at a time in this session, one fresh reviewer at the end. M1 and M4 do not overlap, but running them serially is cheaper.

## 5. Tasks
Every task: write the named test(s) → run and see them fail → implement → `npx vitest run <file>` passes → commit. Paths are in the worktree.

### M0 — Setup (wave 1)
- [x] **M0.1 Worktree and baseline.** `git worktree add /home/nick/zanko-wt/admin-upgrades -b feat/admin-upgrades main`; `npm ci`; write a worktree `.env` with only `DATABASE_URL=file:./preview.db`, `UPLOADS_DIR`, a random session secret and the admin login variables the code requires. `UPLOADS_DIR` is `<worktree>/uploads`; both it and `*.db` are already git-ignored. — verify: `npm test` (record baseline pass count) and `npm run build`. — done: 69 files, 1042 tests pass; build ok
- [x] **M0.2 Schema.** `prisma/schema.prisma`: model `ProductCategory { productId, categoryId; @@id([productId, categoryId]); @@index([categoryId]) }`, cascade on both sides; relations `Product.extraCategories`, `Category.extraProducts`; `Product.erpHold Boolean @default(false)`. Add migration `prisma/migrations/20261208000000_admin_upgrades/`. Add `productCategory.deleteMany()` to `tests/setup.ts`. — verify: back up the live DB with better-sqlite3 `.backup()` to `preview.db`, `npm run db:deploy`; product/category/variant counts equal before and after (A7). Then create a preview-only admin with `npm run admin:reset -- preview@example.com` (it reads the password twice from stdin). — done: counts 62/13/179 unchanged; migration uses ADD COLUMN (no table rebuild)

### M1 — Rich text (wave 2)
- [x] **M1.1 Format helpers and server path.** — done: rich-text.test 10/10 (stripHtml dropped: no SEO/search code reads these fields)
  Create `src/lib/rich-text.ts` (client-safe): `isHtml(s: string): boolean` (true only when it contains a known tag: p, br, strong, b, em, i, u, s, ul, ol, li, h2–h4, a, blockquote, figure, img, table, span, div); `plainToHtml(s: string): string` (escape; blank line → new `<p>`, single newline → `<br>`; `''` → `''`); `stripHtml(s: string): string`.
  Modify `src/lib/admin/products.ts`: section `body` and FAQ `a` go through `cleanRichL10n(v): L10n` (HTML → `sanitizeHtml`, plain stays as typed). `src/lib/catalog.ts` `getProductBySlug` sanitizes HTML bodies/answers again on read.
  Modify `DetailedProduct.tsx`, `OverviewBanner.tsx`: HTML renders with the existing rich-content class from `globals.css`; plain text renders exactly as today.
  Test `tests/lib/rich-text.test.ts`: `isHtml('charges in <2 h & more') === false`; `isHtml('<p>a</p>') === true`; `plainToHtml('a<b\nc\n\nd') === '<p>a&lt;b<br>c</p><p>d</p>'`; `stripHtml('<p>a <strong>b</strong></p><p>c</p>') === 'a b c'`; saving `<p onclick="x">a<script>1</script></p>` stores `<p>a</p>`; the plain legacy string is stored byte-identical.
- [x] **M1.2 Editors.** `ContentEditor.tsx`: section Text and FAQ Answer use `L10nRichField` (new prop `minHeight?: number`, 140 here), seeded with `plainToHtml` for legacy values. A field keeps its original string unless its editor data differs from that editor's own initial data (pure helper `editedValue(original: string, initial: string, current: string): string` in `rich-text.ts`), so opening and saving never converts plain text. Rows get stable keys (`src/components/admin/useStableKeys.ts`: `useStableKeys(items: object[]): string[]` that follows an item through move/edit/remove), because `RichTextEditor` is uncontrolled. `ProductEditor.tsx` Content tab: when the effective layout is Simple, notice "This product uses the Simple page layout, which does not show overview sections or FAQ." — done: stable-keys tests; browser: 23 editors load in 2.2 s, untouched save keeps content (key order only), text follows its section after move
  Test `tests/lib/stable-keys.test.ts` on the pure key-tracking function: after move, remove and edit, each item keeps its key; `editedValue` returns the original when `current === initial` and `current` otherwise.
  UI check: preview server + headless browser: open a product with plain bodies, save untouched → stored JSON identical; type, reorder, save → text stays with its section.
- [x] **M1.3 Translation, SEO and re-import.** `translate/apply.ts`: `l10nSlot(..., isHtml(en))` for section body and FAQ answer. Any use of these fields in SEO/structured data/search uses `stripHtml` (find with `grep -rn "faq\|\.body" src/lib src/app`). `importer/anker.ts` `mergeItems`/refresh: a text section whose old `body.en` is HTML keeps its body, and unmatched HTML sections are kept at the end. — done: translate+importer tests 77/77
  Tests in `translate.test.ts` (HTML translated output is sanitized, plain stays plain) and `importer.test.ts` (refresh keeps `<p><strong>x</strong></p>` body and a hand-formatted extra section; plain imported bodies still refresh).

### M4 — Homepage (wave 2)
- [x] **M4.1 Config.** `src/lib/homepage.ts`: — done: homepage.test 5/5
  `type SectionId = 'banners'|'categories'|'top'|'arrivals'|'discounts'`;
  `type HomepageConfig = { order: SectionId[]; hidden: SectionId[]; headings: Partial<Record<SectionId, L10n>>; categoryIds: number[] | null; topIds: number[]; pinnedDiscountIds: number[] }`;
  `getHomepageConfig()`, `saveHomepageConfig(input, actor)` (drops unknown ids and duplicate sections; max 24 products per list), `getHomepageSections(locale)` returning visible, non-empty sections in order with their data (reuses `toCard`, `storefrontWhere`, `getSaleProducts`, `getNewArrivals(8)`, `getActiveBanners`).
  Default order: banners, categories, top, arrivals, discounts; `categoryIds: null` = all top-level. Discounts: pinned ones that are on sale first, then the rest, max 12.
  Test `tests/lib/homepage.test.ts`: default equals today's content with empty `top`/`discounts` omitted; order/hidden/headings applied; chosen subcategory shown in chosen order; deleted/draft ids skipped; pinned not-on-sale product absent; corrupt JSON → defaults.
- [x] **M4.2 Storefront.** New `src/components/store/ProductCarousel.tsx` (existing product card; CSS scroll-snap; swipe on phones; labelled previous/next buttons on desktop). `app/[locale]/page.tsx` renders `getHomepageSections`. Add `home.topProducts` to the three message files. Discounts keeps the "view all" link to `/sale`. — done: browser uz/ru/en desktop+phone, no overflow, carousel buttons scroll
  UI check: screenshots of the home page in uz/ru/en, desktop and phone; carousel buttons scroll.
- [x] **M4.3 Admin.** `app/admin/(panel)/homepage/page.tsx` + `components/admin/HomepageEditor.tsx` + `ProductPicker.tsx` (search, add, remove, up/down): section list with show/hide, up/down, headings per language; Banners section reuses `BannerList`; category picker (any level). `AdminNav.tsx`: "Banners" → "Homepage" `/admin/homepage`; `permissions.ts` `SECTION.homepage = 'banners'`; `/admin/banners` redirects to `/admin/homepage`; banner new/edit routes stay and link back there. — done: permission+guard tests; browser: pick/reorder/hide/rename saved and shown; /admin/banners redirects
  Test: `permissions.test.ts` (`/admin/homepage` needs `banners`), `admin-actions-guard.test.ts` (save action refuses `BLOG_EDITOR`).
  UI check: in the browser hide, reorder, rename and pick, save, reload the storefront.

### M2 — Categories (wave 3)
- [x] **M2.1 Domain.** `src/lib/admin/categories.ts`: `validate` allows two levels only (parent must be top-level; a category with children cannot get a parent); `deleteCategory(id): Promise<CategoryResult>` refused with a reason when it has subcategories or any product (main or extra), and removes the id from CATEGORY promotions (switching off emptied ones) and homepage picks; `moveCategory(id, dir: -1|1)` among siblings; `setExtraCategory(productId, categoryId, on: boolean)`, `setMainCategory(productId, categoryId)` (drops a duplicate extra). Both bump `product.updatedAt`. — done: categories.test 8/8 (homepage cleanup not needed: ids never reused and missing ones are skipped)
  `products-shared.ts`/`products.ts`/`product-view.ts`: `ProductInput.extraCategoryIds: number[]` (deduplicated, main removed, unknown id → error); duplicate copies them.
  Test `tests/lib/categories.test.ts`: every rule above, including Review focus 5.
- [x] **M2.2 Listings.** `catalog.ts` `getCategoryPage` matches main **or** extra, no duplicates; `product-list.ts` category filter does the same. Promotions, breadcrumb, related, ERP group keep `categoryId`. — done: listing/price/filter tests pass
  Tests in `catalog.test.ts` and `promotions.test.ts` (A5: listed in both; category promo on an extra category does not discount).
- [x] **M2.3 Screen.** Replace `CategoriesEditor.tsx` with a tree (`components/admin/categories/CategoryTree.tsx`, `CategoryPanel.tsx`, `CategoryProducts.tsx`): counts per node; "Add category" / "Add subcategory" in place; edit name in 3 languages, slug auto-filled from English name; move under parent; up/down; delete with reason when refused; "Product page layout: Detailed / Simple" with one-line explanation; product list of the node with search-to-add (as extra, or "make main") and remove extra. Product editor General tab: main picker showing "Parent › Sub" and extra checkboxes. `bulkAction` `setCategory` goes through `setMainCategory`. — done: browser: create, subcategory, extra attach/detach, refused delete, reorder, listings, editor checkbox; no console errors
  UI check: create, subcategory, move, reorder, refused delete, attach and detach in the browser.
- [x] **M2.4 ERP group safety.** `erp/items.ts` `syncGroups`: before creating a child, set the existing parent `is_group = 1` (`erpSetValue`); if a category's group cannot be created, only that category's SKUs fail (listed in `failed`) and stay unlinked so the next run retries; other SKUs continue. Never file a SKU under a substitute group. — done: erp-items tests pass (real ERPNext behaviour still to be checked after deploy)
  Test in `erp-items.test.ts`: new subcategory under an already-synced leaf; failing group insert fails that SKU only, others link.
  Limit: the fake ERP cannot show whether real ERPNext rejects a child under a non-group; check that once on a real subcategory after deploy.

### M3 — Products page (wave 4)
- [x] **M3.1 Add product and ERP hold.** `products.ts` `createProduct(input: { title: L10n; brandId: number | null; categoryId: number; sku: string }, actor): Promise<{ ok: true; id: number } | { ok: false; errors: Record<string,string> }>` → DRAFT, `erpHold: true`, unique slug from title, one variant price 0 stock 0. `duplicateProduct` sets `erpHold` too. `publishProduct` clears it. `ensureErpItems` (default and `all`) skips held products; `erp/status.ts` does not count held SKUs as unlinked. — done: product-workspace.test (create, ERP hold, duplicate held)
  Tests in `admin-products.test.ts` and `erp-items.test.ts` (Review focus 3).
- [x] **M3.2 List data.** `product-list.ts`: `ProductRow.categoryPath: string`, `extraCategories: string[]`, `images: string[]`; variants gain `compareAtUzs`, `imageIndex`; `querySkus(p): Promise<{ rows: SkuRow[]; total: number }>` (page 50; stock and price filters apply per SKU). `ProductListParams.view?: 'grouped'|'skus'`. — done: product-workspace.test (category path, SKU view filters)
  Tests in `product-list.test.ts`.
- [x] **M3.3 SKU edit and delete.** `updateVariantQuick(variantId, patch: { priceUzs?, compareAtUzs?, stock?, colorHex?, imageIndex? }, expected: { priceUzs?, stock? }, actor)` with the same validation, STALE and `ERP_MANAGED` rules as `updateVariantInline`; `deleteVariant(variantId, actor)` refused for open orders and for the last variant of a published product. — done: product-workspace.test (quick edit, SKU delete rules)
  Tests: ERP-linked price/stock refused but old price accepted; stale stock refused; both delete refusals.
- [x] **M3.4 Screen.** `products/page.tsx`, `ProductTable.tsx`, new `SkuTable.tsx`, `QuickEditDrawer.tsx`, `AddProductDialog.tsx`: Grouped (collapsed rows, expand) / All SKUs toggle remembered in a cookie; brand and category path + extras on rows; category filter shows the tree; per-row delete (confirm) for product and SKU; "Add product" opens the editor after saving. Existing filters, bulk actions, CSV export and phone layout keep working. — done: browser: add, quick edit, delete, views remembered, phone fits
  UI check: both views, filters, quick edit, add, delete, publish in the browser, desktop and phone.

### M5 — Verify and review (wave 5)
- [x] **M5.1** `npm test && npm run build` in the worktree (A1). — done: 74 files / 1078 tests pass, build ok
- [x] **M5.2** Preview server on a free port with the copied data; headless browser (`/home/nick/tools/browser`) at desktop and phone width: A2–A6, all three languages; record screenshots paths and results. — done: browser desktop+phone, uz/ru/en: rich text shown, scripts stripped, no overflow, category move/delete, add+publish; screenshots in session scratchpad ui/; found and fixed a blank category form right after create
- [x] **M5.3** Fresh `code-reviewer` over `main..feat/admin-upgrades`; fix real findings; rerun M5.1. — done: fresh reviewer: 0 Critical, 3 Important (fixed), 9 Minor (deferred, see Result); follow-up fixes with failing tests first
- [x] **M5.4** Check `main` for the other author's branding/bot commits, merge `main` into the branch if present, rerun M5.1. Report to the owner and ask for deploy approval. — done: main ebee38e merged into branch without conflicts; 74 files / 1084 tests pass, build ok; deploy approval requested

## 6. Verification
- `npm test` · `npm run build` · migration row counts · browser checks A2–A6.

## 7. Rollback
Nothing live changes until deploy. At deploy: back up `zanko.db` first; the migration only adds a table and a column, so the previous commit runs on the migrated database. Rich text saved by the new editor would show as raw tags on the old code (only for sections edited after deploy).

## Blockers
| Task | Reason | Question / needed | Since |
|---|---|---|---|

## Revisions
- 2026-12-08: the uncommitted branding/bot work noted under Constraints has since been committed to `main` as `0686f19`; the branch starts from it.
- Ruling: no stripHtml helper: no SEO or search code reads section/FAQ text. Cost if wrong: tags in a snippet.
- Ruling: deleting a category leaves the homepage config: ids are never reused and missing ids are skipped. Cost if wrong: none visible.
- Ruling: extraCategoryIds omitted means unchanged. Cost if wrong: a caller that meant "clear" keeps extras.
- Ruling: this file is the ledger instead of the executing-plans scripts (vibe rule).
- Ruling: new SKUs are checked against other products ignoring letter case; whether ERPNext really merges such codes was not tested. Cost if wrong: a legitimate case-only SKU is refused.
- Ruling: real ERPNext behaviour (leaf group turned into parent) is proven only on the fake ERP; check one real subcategory after deploy. Cost if wrong: that category's SKUs wait, shown on the dashboard.
- Ruling: CKEditor load timing (reviewer declined): browser check showed an untouched save keeps content. Cost if wrong: a plain field saved as HTML.
- Ruling: live data not scanned by the reviewer; checks used a copy of it. Cost if wrong: an unseen odd value renders differently.
- Ruling: look and accessibility of new screens judged by screenshots only, no screen-reader test. Cost if wrong: harder keyboard/reader use.
- Ruling: the stale quick-edit fix is verified by a browser script, not a unit test (no component tests in repo).

## Result
Delivered: R1-R4 on branch feat/admin-upgrades (worktree /home/nick/zanko-wt/admin-upgrades). Deployed to zanko.uz 2026-12-08 15:21 (owner approved): main fast-forwarded to e6f32c7, pushed to GitHub.
Checks run: 74 test files / 1084 tests; production build; migration row counts unchanged on a data copy (62/13/179); browser checks desktop and phone, uz/ru/en; filters in both product views match database counts.
Gaps: real ERPNext not exercised; ERP dashboard warning never rendered in a browser (ERP off in preview).
Deferred minors:
1. updateVariantQuick does not validate `expected` (admin-only hardening).
2. SkuActions, ProductTable delete and category screens show nothing if the request itself fails.
3. List SKU delete: confirm text omits remaining stock and that the ERP item stays; product status read outside the transaction.
4. ERP group lookup can reuse a "(Zanko)" group under another parent (existing behaviour).
5. ensureErpItems({variantIds}) ignores erpHold (no caller uses it that way).
6. Category panel shows an empty "New category" form for a moment after create, or if the selected one was deleted elsewhere.
7. A sort/page link in Grouped view can follow the cookie into All SKUs if it was changed in another tab.
8. All SKUs: a search matching both title and a SKU shows only matching SKUs; "SKU" header sorts by product title.
9. Storefront search indexes only the main category name.
Follow-ups: after deploy check one real subcategory in ERPNext and the dashboard ERP card.

## Handoff
Live since 2026-12-08 15:21 (main e6f32c7, pushed to GitHub). After deploy: 92 public pages 200, admin pages ask for login, ERP sync no errors, row counts unchanged. Still open: check one real new subcategory in ERPNext when the owner first adds one.
Rollback: git reset the live checkout to ce86873 (or revert), restore .next from zanko-data/backups/next-build-pre-admin-upgrades-2026-12-08-1520, restart zanko; the database can stay (DB backup: zanko-pre-admin-upgrades-2026-12-08-1520.db). Run prisma generate after the reset.
