// Run: node --test scripts/erp/quick-import/logic.check.mjs
import test from 'node:test'
import assert from 'node:assert/strict'
import './logic.js'
const QI = globalThis.QI

const items = [
  { name: 'ABC-1', item_name: 'Plain', has_serial_no: 0 },
  { name: 'SER-A', item_name: 'Series', has_serial_no: 1, serial_no_series: 'X.#####' },
  { name: 'SER-N', item_name: 'NoSeries', has_serial_no: 1, serial_no_series: '' },
]
const line = (code, qty, price, serials = []) => ({ item_code: code, qty, price, serials })
const state = (o = {}) => ({ supplier: 'Tanita', currency: 'UZS', rate: 1, mode: 'debt', lines: [line('ABC-1', 2, 1000)], ...o })

test('parses human numbers', () => {
  assert.equal(QI.num('1 200 000'), 1200000)
  assert.equal(QI.num('1,200,000.50'), 1200000.5)
  assert.equal(QI.num('12,5'), 12.5)
  assert.equal(QI.num(7), 7)
  for (const bad of ['', 'abc', '1.2.3', null]) assert.ok(Number.isNaN(QI.num(bad)), String(bad))
})

test('reads a sheet, case-insensitive headers and SKUs, skips blank rows', () => {
  const r = QI.readRows([['SKU', 'Qty', 'Price', 'Serials'], ['abc-1', 3, '1 000'], [], ['SER-N', 2, 5, 'a1; a2']], items)
  assert.deepEqual(r.errors, [])
  assert.deepEqual(r.lines, [line('ABC-1', 3, 1000), line('SER-N', 2, 5, ['a1', 'a2'])])
})

test('sheet errors name the row and return no lines', () => {
  const r = QI.readRows([['sku', 'qty', 'price'], ['NOPE', 1, 1], ['ABC-1', 1, 1], ['abc-1', 2, 1], ['SER-A', 'x', 1]], items)
  assert.equal(r.lines.length, 0)
  assert.match(r.errors.join('|'), /Row 2.*NOPE/)
  assert.match(r.errors.join('|'), /Row 4.*twice/)
  assert.match(r.errors.join('|'), /Row 5.*qty/)
  assert.match(QI.readRows([['name', 'qty']], items).errors[0], /sku, qty, price/)
})

test('validates', () => {
  const bad = (o, re) => assert.match(QI.validate(state(o), items).join('|'), re)
  assert.deepEqual(QI.validate(state(), items), [])
  bad({ supplier: '' }, /supplier/i)
  bad({ lines: [] }, /product/i)
  bad({ lines: [line('ABC-1', 1.5, 10)] }, /whole/)
  bad({ lines: [line('ABC-1', 1, NaN)] }, /price/)
  bad({ currency: 'USD', rate: NaN }, /rate/i)
  bad({ lines: [line('SER-N', 2, 10)] }, /serial/)
  bad({ lines: [line('SER-N', 2, 10, ['a', 'a'])] }, /serial/)
  bad({ lines: [line('SER-A', 2, 10, ['a'])] }, /serial/)
  assert.deepEqual(QI.validate(state({ lines: [line('SER-A', 2, 10)] }), items), [])
})

test('supplier currency rules', () => {
  assert.equal(QI.account(null, 'UZS').creditTo, 'Creditors - Z')
  assert.equal(QI.account(null, 'USD').creditTo, 'Creditors USD - Z')
  assert.equal(QI.account('USD', 'USD').creditTo, 'Creditors USD - Z')
  assert.match(QI.account('USD', 'UZS').error, /USD/)
  const mixed = QI.account('UZS', 'USD')
  assert.equal(mixed.creditTo, 'Creditors - Z')
  assert.match(mixed.note, /som/)
})

test('builds one submitted stock invoice', () => {
  const d = QI.invoice(state({ currency: 'USD', rate: 12000, mode: 'prepaid', lines: [line('ABC-1', 3, 10.1), line('SER-N', 1, 5, ['s1'])] }), 'Creditors USD - Z')
  assert.equal(d.doctype, 'Purchase Invoice')
  assert.equal(d.docstatus, 1)
  assert.equal(d.update_stock, 1)
  assert.equal(d.conversion_rate, 12000)
  assert.equal(d.is_paid, 1)
  assert.equal(d.paid_amount, 35.3)
  assert.equal(d.cash_bank_account, 'Cash - Z')
  assert.equal(d.items[1].serial_no, 's1')
  const debt = QI.invoice(state(), 'Creditors - Z')
  assert.equal(debt.conversion_rate, 1)
  assert.ok(!debt.is_paid && !debt.paid_amount)
})

const prices = () => QI.lastPrices([
  { item_code: 'ABC-1', currency: 'UZS', rate: 900 },
  { item_code: 'ABC-1', currency: 'USD', rate: 7 },
  { item_code: 'ABC-1', currency: 'UZS', rate: 800 },
])

test('suggests the newest price of the same currency only', () => {
  const m = prices()
  assert.equal(QI.suggest(m, 'ABC-1', 'UZS'), 900)
  assert.equal(QI.suggest(m, 'ABC-1', 'USD'), 7)
  assert.ok(Number.isNaN(QI.suggest(m, 'SER-A', 'UZS')))
})

test('currency switch re-prices pre-filled lines and keeps typed ones', () => {
  const lines = [{ ...line('ABC-1', 1, 900), auto: true }, { ...line('ABC-1', 1, 555), auto: false }, { ...line('SER-A', 1, NaN), auto: true }]
  QI.reprice(lines, prices(), 'USD')
  assert.deepEqual(lines.map((l) => l.price), [7, 555, NaN])
  const only = [{ ...line('SER-A', 1, 900), auto: true }]
  QI.reprice(only, prices(), 'USD')
  assert.ok(Number.isNaN(only[0].price), 'a som price must not stay as dollars')
})

test('qty steps never go below 1', () => {
  assert.equal(QI.step(NaN, 1), 1)
  assert.equal(QI.step(1, -1), 1)
  assert.equal(QI.step(5, 1), 6)
  assert.equal(QI.step(2.5, 1), 1)
})

test('counts products and pieces', () => {
  assert.deepEqual(QI.counts([line('a', 2, 1), line('b', NaN, 1), line('c', 3, 1)]), { products: 3, pieces: 5 })
})

test('totals what is owed per currency, som first', () => {
  const d = (outstanding_amount, party_account_currency) => ({ outstanding_amount, party_account_currency })
  assert.deepEqual(QI.owed([d(10.1, 'USD'), d(500, 'UZS'), d(0.2, 'USD')]), [{ currency: 'UZS', total: 500 }, { currency: 'USD', total: 10.3 }])
  assert.deepEqual(QI.owed([]), [])
})

test('finds prices entered under another currency', () => {
  const lines = [{ ...line('a', 1, 150000), priceCur: 'UZS' }, { ...line('b', 1, 7), priceCur: 'USD' }, { ...line('c', 1, 7), auto: true }, { ...line('d', 1, NaN), priceCur: 'UZS' }]
  assert.deepEqual(QI.otherCurrency(lines, 'USD').map((l) => l.item_code), ['a'])
})

test('a price per box is not suggested for a single piece', () => {
  const m = QI.lastPrices([{ item_code: 'a', currency: 'UZS', rate: 1000000, conversion_factor: 10 }, { item_code: 'a', currency: 'UZS', rate: 90000, conversion_factor: 1 }])
  assert.equal(QI.suggest(m, 'a', 'UZS'), 90000)
})
