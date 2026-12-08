// Pure rules of the ERP Quick Import page. Plain script: sets globalThis.QI.
;(function () {
  const COMPANY = 'Zanko', WAREHOUSE = 'Stores - Z', CASH = 'Cash - Z'
  const PAYABLE = { UZS: 'Creditors - Z', USD: 'Creditors USD - Z' }

  const round2 = (n) => Math.round((n + Number.EPSILON) * 100) / 100

  function num(v) {
    if (typeof v === 'number') return v
    let s = String(v ?? '').replace(/\s/g, '')
    if (/^\d{1,3}(,\d{3})+(\.\d+)?$/.test(s)) s = s.replace(/,/g, '')
    else s = s.replace(',', '.')
    return /^\d+(\.\d+)?$/.test(s) ? Number(s) : NaN
  }

  const splitSerials = (v) => String(v ?? '').split(/[\n,;]+/).map((s) => s.trim()).filter(Boolean)
  const positive = (n) => Number.isFinite(n) && n > 0
  const wholeQty = (n) => positive(n) && Number.isInteger(n)

  function readRows(matrix, items) {
    const head = (matrix[0] || []).map((h) => String(h ?? '').trim().toLowerCase())
    const col = { sku: head.indexOf('sku'), qty: head.indexOf('qty'), price: head.indexOf('price'), serials: head.indexOf('serials') }
    if (col.sku < 0 || col.qty < 0 || col.price < 0) return { lines: [], errors: ['The first row must have the columns sku, qty, price (serials is optional).'] }
    const byCode = new Map(items.map((i) => [i.name.toLowerCase(), i.name]))
    const lines = [], errors = [], seen = new Set()
    matrix.slice(1).forEach((row, i) => {
      const sku = String(row[col.sku] ?? '').trim()
      if (!row.some((c) => String(c ?? '').trim())) return
      const at = 'Row ' + (i + 2) + ': '
      const code = byCode.get(sku.toLowerCase())
      const qty = num(row[col.qty]), price = num(row[col.price])
      if (!code) return errors.push(at + 'unknown SKU "' + sku + '"')
      if (seen.has(code)) return errors.push(at + 'SKU "' + sku + '" is listed twice')
      seen.add(code)
      if (!wholeQty(qty)) errors.push(at + 'qty must be a whole number above 0')
      if (!positive(price)) errors.push(at + 'price must be a number above 0')
      lines.push({ item_code: code, qty, price, serials: col.serials < 0 ? [] : splitSerials(row[col.serials]) })
    })
    if (!errors.length && !lines.length) errors.push('The file has no product rows.')
    return { lines: errors.length ? [] : lines, errors }
  }

  function validate(state, items) {
    const errors = [], byName = new Map(items.map((i) => [i.name, i]))
    if (!state.supplier) errors.push('Choose a supplier.')
    if (!state.lines.length) errors.push('Add at least one product.')
    if (state.currency === 'USD' && !positive(state.rate)) errors.push('Enter the exchange rate.')
    const serialsSeen = new Set()
    for (const l of state.lines) {
      const item = byName.get(l.item_code), label = l.item_code + ': '
      if (!wholeQty(l.qty)) errors.push(label + 'qty must be a whole number above 0')
      if (!positive(l.price)) errors.push(label + 'enter the import price')
      if (!item || !item.has_serial_no) continue
      const s = l.serials
      if (!s.length && item.serial_no_series) continue
      if (s.length !== l.qty) errors.push(label + 'needs ' + l.qty + ' serial numbers, got ' + s.length)
      if (s.some((x) => serialsSeen.has(x) || !serialsSeen.add(x))) errors.push(label + 'a serial number is repeated')
    }
    return errors
  }

  // ERPNext allows one payable currency per supplier; the first purchase fixes it.
  function account(supplierCurrency, currency) {
    const party = supplierCurrency || currency
    if (party === 'USD' && currency !== 'USD') return { error: 'This supplier works in USD. Enter the prices in USD.' }
    const note = party !== currency ? "This supplier's account is in som, so a debt is saved in som at this rate." : ''
    return { creditTo: PAYABLE[party], partyCurrency: party, note }
  }

  const total = (lines) => round2(lines.reduce((sum, l) => sum + round2(l.qty * round2(l.price)), 0))

  function invoice(state, creditTo) {
    const usd = state.currency === 'USD'
    const doc = {
      doctype: 'Purchase Invoice', docstatus: 1, company: COMPANY, supplier: state.supplier,
      currency: state.currency, conversion_rate: usd ? state.rate : 1,
      buying_price_list: 'Zanko Buying', price_list_currency: 'UZS', plc_conversion_rate: 1,
      ignore_pricing_rule: 1, disable_rounded_total: 1, credit_to: creditTo,
      update_stock: 1, set_warehouse: WAREHOUSE,
      items: state.lines.map((l) => ({
        item_code: l.item_code, qty: l.qty, rate: round2(l.price), warehouse: WAREHOUSE,
        ...(l.serials.length ? { use_serial_batch_fields: 1, serial_no: l.serials.join('\n') } : {}),
      })),
    }
    if (state.mode === 'prepaid') Object.assign(doc, { is_paid: 1, mode_of_payment: 'Cash', cash_bank_account: CASH, paid_amount: total(state.lines) })
    return doc
  }

  // rows: submitted purchase rows, newest first
  function lastPrices(rows) {
    const map = new Map()
    for (const r of rows) {
      const key = r.item_code + '|' + r.currency
      if ((r.conversion_factor || 1) === 1 && !map.has(key)) map.set(key, r.rate)
    }
    return map
  }
  const suggest = (map, code, currency) => (map.has(code + '|' + currency) ? map.get(code + '|' + currency) : NaN)
  // Only prices the page filled in itself follow the currency; typed ones are left alone.
  function reprice(lines, map, currency) {
    for (const l of lines) if (l.auto) l.price = suggest(map, l.item_code, currency)
  }

  // Typed or uploaded prices stay on a currency switch, so Save has to ask about them.
  const otherCurrency = (lines, currency) => lines.filter((l) => !l.auto && l.priceCur && l.priceCur !== currency && positive(l.price))

  const step = (qty, delta) => (Number.isInteger(qty) ? Math.max(1, qty + delta) : 1)
  const counts = (lines) => ({ products: lines.length, pieces: lines.reduce((n, l) => n + (wholeQty(l.qty) ? l.qty : 0), 0) })

  function owed(debts) {
    const sums = new Map()
    for (const d of debts) sums.set(d.party_account_currency, round2((sums.get(d.party_account_currency) || 0) + d.outstanding_amount))
    return [...sums].map(([currency, total]) => ({ currency, total })).sort((a, b) => (a.currency === 'UZS' ? -1 : b.currency === 'UZS' ? 1 : a.currency.localeCompare(b.currency)))
  }

  globalThis.QI = { COMPANY, WAREHOUSE, CASH, num, round2, splitSerials, readRows, validate, account, total, invoice, lastPrices, suggest, reprice, otherCurrency, step, counts, owed }
})()
