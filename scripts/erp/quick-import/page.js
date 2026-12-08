frappe.ready(function () {
  if (!document.getElementById('qi')) return
  if (!frappe.session || frappe.session.user === 'Guest') {
    location.href = '/login?redirect-to=/quick-import'
    return
  }

  document.getElementById('qi').innerHTML = window.QI_HTML
  const $id = (id) => document.getElementById(id)
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c])
  const money = (n, cur) => Number(n).toLocaleString('en-US', { maximumFractionDigits: 2 }).replace(/,/g, ' ') + ' ' + cur
  const state = { supplier: '', currency: 'UZS', rate: NaN, mode: '', lines: [] }
  let items = [], itemByName = new Map(), supplierCurrency = null, supplierReady = false, busy = false

  // Not frappe.call: on website pages it never reports a refused request back to the caller.
  const NO_ANSWER = 'The server did not answer. Check "All purchases" before saving again.'
  async function call(method, args) {
    let res, data
    try {
      res = await fetch('/api/method/' + method, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json', 'X-Frappe-CSRF-Token': frappe.csrf_token },
        body: JSON.stringify(args),
      })
      data = await res.json()
    } catch (e) { throw new Error(NO_ANSWER) }
    if (!res.ok) throw new Error(serverMessage(data))
    return data.message
  }
  function serverMessage(r) {
    try {
      const list = JSON.parse(r._server_messages || '[]').map((m) => JSON.parse(m).message)
      if (list.length) return list.join('\n').replace(/<[^>]*>/g, '')
    } catch (e) { /* fall through */ }
    return r.exception || r.exc_type || NO_ANSWER
  }
  const getList = (doctype, fields, filters, extra) => call('frappe.client.get_list', { doctype, fields, filters, limit_page_length: 0, ...extra })

  function say(text, ok) {
    const box = $id('qi-msg')
    box.className = ok ? 'ok' : 'bad'
    box.innerHTML = text
    if (text) box.scrollIntoView({ block: 'nearest' })
  }
  const fail = (e) => say(esc(e.message || e), false)

  // ---- supplier and currency
  async function loadSuppliers(selected) {
    const list = await getList('Supplier', ['name'], { disabled: 0 }, { order_by: 'name asc' })
    $id('qi-supplier').innerHTML = '<option value="">Choose…</option>' + list.map((s) => '<option value="' + esc(s.name) + '">' + esc(s.name) + '</option>').join('')
    $id('qi-supplier').value = selected || ''
    await pickSupplier()
  }
  async function pickSupplier() {
    const name = $id('qi-supplier').value
    state.supplier = name
    supplierCurrency = null
    supplierReady = false
    if (name) {
      const gl = await getList('GL Entry', ['account_currency'], { company: QI.COMPANY, party_type: 'Supplier', party: name, is_cancelled: 0 }, { limit_page_length: 1 })
      if ($id('qi-supplier').value !== name) return
      supplierCurrency = gl.length ? gl[0].account_currency : null
      if (supplierCurrency === 'USD') setCurrency('USD')
    }
    supplierReady = true
    showNote()
  }
  function showNote() {
    const a = state.supplier ? QI.account(supplierCurrency, state.currency) : {}
    $id('qi-note').textContent = a.error || a.note || ''
  }
  async function newSupplier() {
    const name = (prompt('New supplier name') || '').trim()
    if (!name) return
    try {
      const doc = await call('frappe.client.insert', { doc: { doctype: 'Supplier', supplier_name: name } })
      await loadSuppliers(doc.name)
    } catch (e) { fail(e) }
  }
  function setCurrency(cur) {
    state.currency = cur
    $id('qi-currency').value = cur
    $id('qi-rate-box').hidden = cur !== 'USD'
    showNote()
    render()
  }
  async function cbuRate() {
    try {
      const r = await fetch('https://cbu.uz/ru/arkhiv-kursov-valyut/json/USD/')
      return Number((await r.json())[0].Rate) || NaN
    } catch (e) { return NaN }
  }

  // ---- products
  // Small copies made by install.py; a product added later has none and shows its original.
  function picture(item) {
    if (!item.image) return ''
    let full = item.image, small = item.image
    try {
      full = encodeURI(decodeURI(item.image))
      small = item.image.startsWith('/files/') ? '/files/qi-thumbs/' + encodeURIComponent(decodeURIComponent(item.image.split('/').pop())) + '.jpg' : full
    } catch (e) { small = full }
    return '<img src="' + esc(small) + '" data-full="' + esc(full) + '" onerror="this.onerror=null;this.src=this.dataset.full" alt="" loading="lazy">'
  }
  function search() {
    const words = $id('qi-search').value.toLowerCase().split(/\s+/).filter(Boolean)
    const hits = words.length ? items.filter((i) => words.every((w) => (i.name + ' ' + i.item_name).toLowerCase().includes(w))).slice(0, 20) : []
    $id('qi-results').innerHTML = hits.map((i) => '<button type="button" class="qi-hit" data-code="' + esc(i.name) + '">' + picture(i) + '<span>' + esc(i.item_name) + '<small>' + esc(i.name) + '</small></span></button>').join('')
  }
  function add(code) {
    let line = state.lines.find((l) => l.item_code === code)
    if (!line) state.lines.push((line = { item_code: code, qty: 1, price: NaN, serials: [] }))
    $id('qi-search').value = ''
    search()
    render()
  }

  function render() {
    $id('qi-lines').innerHTML = state.lines.map((l, i) => {
      const item = itemByName.get(l.item_code)
      const serial = item.has_serial_no
        ? '<textarea data-i="' + i + '" data-f="serials" rows="2" placeholder="Serial numbers, one per line' + (item.serial_no_series ? ' (empty = automatic)' : '') + '">' + esc(l.serials.join('\n')) + '</textarea>'
        : ''
      return '<tr><td>' + picture(item) + '</td><td>' + esc(item.item_name) + '<small>' + esc(l.item_code) + '</small>' + serial + '</td>' +
        '<td><input class="qi-qty" inputmode="numeric" aria-label="Qty" data-i="' + i + '" data-f="qty" value="' + (Number.isNaN(l.qty) ? '' : l.qty) + '"></td>' +
        '<td><input class="qi-price" inputmode="decimal" aria-label="Import price" data-i="' + i + '" data-f="price" value="' + (Number.isNaN(l.price) ? '' : l.price) + '"></td>' +
        '<td id="qi-sum-' + i + '"></td><td><button type="button" class="qi-btn" data-remove="' + i + '" aria-label="Remove">×</button></td></tr>'
    }).join('')
    totals()
  }
  function totals() {
    state.lines.forEach((l, i) => {
      const sum = QI.total([l])
      $id('qi-sum-' + i).textContent = Number.isNaN(sum) ? '' : money(sum, state.currency)
    })
    const t = QI.total(state.lines.filter((l) => l.qty > 0 && l.price > 0))
    const inSom = state.currency === 'USD' && state.rate > 0 ? ' = ' + money(Math.round(t * state.rate), 'UZS') : ''
    $id('qi-total').textContent = state.lines.length ? 'Total: ' + money(t, state.currency) + inSom : ''
  }

  async function upload(file) {
    try {
      if (!window.XLSX) throw new Error('The Excel reader did not load. Reload the page.')
      const buf = await file.arrayBuffer()
      const book = /\.csv$/i.test(file.name)
        ? XLSX.read(new TextDecoder().decode(buf), { type: 'string', raw: true })
        : XLSX.read(buf, { type: 'array' })
      const matrix = XLSX.utils.sheet_to_json(book.Sheets[book.SheetNames[0]], { header: 1, raw: true, defval: '' })
      const read = QI.readRows(matrix, items)
      if (read.errors.length) return say(esc('Nothing was loaded from the file:\n' + read.errors.slice(0, 20).join('\n')), false)
      state.lines = read.lines
      render()
      say(esc(read.lines.length + ' products loaded. Check them, choose Prepaid or Debt, then press Save.'), true)
    } catch (e) { fail(e) }
  }

  // ---- save
  async function save() {
    if (busy) return
    const errors = QI.validate(state, items)
    if (!state.mode) errors.push('Choose Prepaid or Debt.')
    if (state.supplier && !supplierReady) errors.push('Still loading the supplier, press Save again.')
    const acc = errors.length ? null : QI.account(supplierCurrency, state.currency)
    if (acc && acc.error) errors.push(acc.error)
    if (errors.length) return say(esc(errors.join('\n')), false)
    setBusy(true)
    try {
      const doc = await call('frappe.client.insert', { doc: QI.invoice(state, acc.creditTo) })
      state.lines = []
      state.mode = ''
      document.querySelectorAll('input[name=qi-mode]').forEach((r) => (r.checked = false))
      render()
      await pickSupplier()
      await loadDebts()
      say('Saved ' + link(doc.name) + ': ' + esc(money(doc.grand_total, doc.currency)) + ', ' + (doc.is_paid ? 'paid' : 'debt') + '. Stock is updated.', true)
    } catch (e) { fail(e) }
    setBusy(false)
  }
  function setBusy(v) {
    busy = v
    $id('qi-save').disabled = v
  }
  const link = (name) => '<a href="/app/purchase-invoice/' + encodeURIComponent(name) + '">' + esc(name) + '</a>'

  // ---- debts
  async function loadDebts() {
    const list = await getList('Purchase Invoice', ['name', 'supplier', 'posting_date', 'outstanding_amount', 'party_account_currency'],
      { company: QI.COMPANY, docstatus: 1, outstanding_amount: ['>', 0] }, { order_by: 'posting_date asc' })
    $id('qi-debts').innerHTML = list.length
      ? list.map((d) => '<tr><td>' + esc(d.supplier) + '<small>' + link(d.name) + ' · ' + esc(d.posting_date) + '</small></td><td>' + esc(money(d.outstanding_amount, d.party_account_currency)) + '</td>' +
          '<td><button type="button" class="qi-btn" data-pay="' + esc(d.name) + '" data-due="' + d.outstanding_amount + '" data-cur="' + esc(d.party_account_currency) + '">Mark paid</button></td></tr>').join('')
      : '<tr><td>No debts.</td></tr>'
  }
  async function pay(name, due, cur) {
    if (busy) return
    const typed = prompt('How much did you pay, in ' + cur + '?', due)
    if (typed === null) return
    const amount = QI.round2(QI.num(typed))
    if (!(amount > 0) || amount > due) return say(esc('Enter an amount between 0 and ' + due + '.'), false)
    let rate = 1
    if (cur === 'USD') {
      const suggested = await cbuRate()
      const t = prompt("Today's exchange rate, 1 USD = how many UZS?", suggested || '')
      if (t === null) return
      rate = QI.num(t)
      if (!(rate > 0)) return say('Enter the exchange rate.', false)
    }
    setBusy(true)
    try {
      const pe = await call('erpnext.accounts.doctype.payment_entry.payment_entry.get_payment_entry', { dt: 'Purchase Invoice', dn: name, bank_account: QI.CASH })
      Object.assign(pe, {
        docstatus: 1, mode_of_payment: 'Cash', paid_from: QI.CASH, paid_from_account_currency: 'UZS',
        source_exchange_rate: 1, target_exchange_rate: rate,
        paid_amount: QI.round2(amount * rate), received_amount: amount,
      })
      pe.references[0].allocated_amount = amount
      await call('frappe.client.insert', { doc: pe })
      await loadDebts()
      say(esc('Payment of ' + money(amount, cur) + ' saved for ' + name + '.'), true)
    } catch (e) { fail(e) }
    setBusy(false)
  }

  // ---- wiring
  const root = $id('qi')
  root.addEventListener('input', (e) => {
    const t = e.target
    if (t.id === 'qi-search') return search()
    if (t.id === 'qi-rate') { state.rate = QI.num(t.value); return totals() }
    if (t.name === 'qi-mode') { state.mode = t.value; return }
    if (t.dataset.f) {
      const line = state.lines[t.dataset.i]
      line[t.dataset.f] = t.dataset.f === 'serials' ? QI.splitSerials(t.value) : QI.num(t.value)
      totals()
    }
  })
  root.addEventListener('change', (e) => {
    const t = e.target
    if (t.id === 'qi-supplier') pickSupplier().catch(fail)
    if (t.id === 'qi-currency') setCurrency(t.value)
    if (t.id === 'qi-file' && t.files[0]) { upload(t.files[0]); t.value = '' }
  })
  root.addEventListener('click', (e) => {
    const t = e.target.closest('button')
    if (!t) return
    if (t.id === 'qi-save') save()
    else if (t.id === 'qi-new-supplier') newSupplier()
    else if (t.dataset.code) add(t.dataset.code)
    else if (t.dataset.remove) { state.lines.splice(Number(t.dataset.remove), 1); render() }
    else if (t.dataset.pay) pay(t.dataset.pay, Number(t.dataset.due), t.dataset.cur)
  })

  const script = document.createElement('script')
  script.src = '/files/quick-import-xlsx.js'
  document.head.appendChild(script)

  ;(async () => {
    items = await getList('Item', ['name', 'item_name', 'image', 'has_serial_no', 'serial_no_series'], { disabled: 0, is_stock_item: 1, has_variants: 0 }, { order_by: 'item_name asc' })
    itemByName = new Map(items.map((i) => [i.name, i]))
    await loadSuppliers()
    await loadDebts()
    const rate = await cbuRate()
    if (rate && !$id('qi-rate').value) { $id('qi-rate').value = rate; state.rate = rate; totals() }
  })().catch(fail)
})
