# ERP Quick Import (design + plan)

## Design (approved by owner 2026-12-08, with "use USD too with exchange rate, and add 2027 fiscal year")
- Why: receiving stock in ERPNext took three documents; owner wants pick product, qty, import price, save.
- Page /quick-import on the ERP site, ERP login. Supplier picker + quick add, product search with photos,
  Excel/CSV upload (sku, qty, price, optional serials), sample file, Prepaid / Debt, unpaid list with Mark paid.
- UZS or USD with an exchange rate (pre-filled from cbu.uz, editable).
- One Save = one submitted Purchase Invoice with update_stock=1 (Zanko, Stores - Z). Prepaid = paid from Cash - Z.
- ERPNext rule: one payable currency per supplier. A supplier's first purchase fixes it. USD supplier: debts stay
  in USD, UZS purchases are refused with a message. UZS supplier buying in USD: debt is saved in som, page says so.
- Non-goals: custom Frappe app/image, perpetual inventory, bank accounts, editing/cancelling (use ERP document).
- Approaches: (A, chosen) ERP Web Page calling standard API: same login, no image rebuild.
  (B) zanko.uz admin page: not on the ERP site as asked. (C) custom Frappe app: needs a custom image.

## Plan (executed inline)
Files in scripts/erp/quick-import/: logic.js (pure rules), logic.check.mjs (node --test), page.html, page.js,
install.py (Web Page, files, Creditors USD - Z, Fiscal Year 2027; idempotent), make-sample.cjs.
1. logic.js test-first: number parsing, sheet reading, validation, supplier currency, invoice document.
2. Page + installer.
3. Throwaway ERP copy restored from a fresh backup, webhooks disabled: browser test of UZS/USD x prepaid/debt,
   Mark paid, file upload, serial items; check stock, ledger and 2027 date.
4. Install on live ERP, read-only browser check, commit.

## Review focus
- SKUs not found / listed twice / blank rows / "1 200 000" style numbers: nothing saved until fixed.
- Double click on Save: one document only.
- Serial item without series and no serials: clear message before saving.
- USD payment at a different rate than purchase: debt closes fully.
- Not logged in: sent to login.
