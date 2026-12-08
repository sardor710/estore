// Runs inside the ERP side menu. `root` is the shadow root of the Custom HTML Block; it runs again on every visit.
function startQuickImport(root) {
  const host = root.querySelector('#qi')
  if (!host) return
  host.innerHTML = window.QI_HTML
  const $id = (id) => root.getElementById(id)
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c])
  const money = (n, cur) => Number(n).toLocaleString('en-US', { maximumFractionDigits: 2 }).replace(/,/g, ' ') + ' ' + cur
  const state = { supplier: '', currency: 'UZS', rate: NaN, mode: '', lines: [] }
  let items = [], itemByName = new Map(), stock = new Map(), prices = new Map(), supplierCurrency = null, supplierReady = false, busy = false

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
  function newSupplier() {
    const dialog = new frappe.ui.Dialog({
      title: 'New supplier',
      fields: [{ fieldname: 'name', fieldtype: 'Data', label: 'Supplier name', reqd: 1 }],
      primary_action_label: 'Add',
      primary_action: async ({ name }) => {
        dialog.hide()
        try {
          const doc = await call('frappe.client.insert', { doc: { doctype: 'Supplier', supplier_name: name.trim() } })
          await loadSuppliers(doc.name)
        } catch (e) { fail(e) }
      },
    })
    dialog.show()
  }
  function setCurrency(cur) {
    state.currency = cur
    root.querySelector('input[name=qi-currency][value=' + cur + ']').checked = true
    QI.reprice(state.lines, prices, cur)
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
    if (!state.lines.some((l) => l.item_code === code)) {
      state.lines.push({ item_code: code, qty: 1, price: QI.suggest(prices, code, state.currency), serials: [], auto: true })
    }
    $id('qi-search').value = ''
    search()
    render()
  }

  const shown = (n) => (Number.isNaN(n) ? '' : n)
  function render() {
    $id('qi-lines').innerHTML = state.lines.map((l, i) => {
      const item = itemByName.get(l.item_code)
      const serial = item.has_serial_no
        ? '<textarea data-i="' + i + '" data-f="serials" rows="2" placeholder="Serial numbers, one per line' + (item.serial_no_series ? ' (empty = automatic)' : '') + '">' + esc(l.serials.join('\n')) + '</textarea>'
        : ''
      const hint = Number.isNaN(QI.suggest(prices, l.item_code, state.currency)) && item.last_purchase_rate > 0
        ? '<small>last: ' + esc(money(item.last_purchase_rate, 'UZS')) + '</small>' : ''
      return '<div class="qi-line">' + (picture(item) || '<span></span>') +
        '<div>' + esc(item.item_name) + '<small>' + esc(l.item_code) + ' · in stock: ' + (stock.get(l.item_code) || 0) + '</small>' + serial + '</div>' +
        '<div class="qi-stepper"><button type="button" class="qi-btn" data-step="-1" data-i="' + i + '" aria-label="One less">−</button>' +
          '<input inputmode="numeric" aria-label="Qty" data-i="' + i + '" data-f="qty" value="' + shown(l.qty) + '">' +
          '<button type="button" class="qi-btn" data-step="1" data-i="' + i + '" aria-label="One more">+</button></div>' +
        '<div><input class="qi-price" inputmode="decimal" aria-label="Import price" placeholder="Price" data-i="' + i + '" data-f="price" value="' + shown(l.price) + '">' + hint + '</div>' +
        '<div class="qi-sum" id="qi-sum-' + i + '"></div>' +
        '<button type="button" class="qi-x" data-remove="' + i + '" aria-label="Remove">×</button></div>'
    }).join('') || '<div class="qi-empty">Search a product above, or upload an Excel file.</div>'
    totals()
  }
  function totals() {
    state.lines.forEach((l, i) => {
      const sum = QI.total([l])
      $id('qi-sum-' + i).textContent = Number.isNaN(sum) ? '' : money(sum, state.currency)
    })
    const n = QI.counts(state.lines)
    const t = QI.total(state.lines.filter((l) => l.qty > 0 && l.price > 0))
    const inSom = state.currency === 'USD' && state.rate > 0 ? '<small>= ' + esc(money(Math.round(t * state.rate), 'UZS')) + '</small>' : ''
    $id('qi-count').textContent = n.products + (n.products === 1 ? ' product · ' : ' products · ') + n.pieces + ' pcs'
    $id('qi-total').innerHTML = esc(money(t, state.currency)) + inSom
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
      state.lines = read.lines.map((l) => ({ ...l, priceCur: state.currency }))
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
    const other = QI.otherCurrency(state.lines, state.currency)
    if (!other.length) return send(acc)
    const was = other[0].priceCur, now = state.currency
    frappe.confirm(
      other.length + ' price(s) were entered while the currency was <b>' + was + '</b>, for example ' + esc(money(other[0].price, '')) + '. Save them as <b>' + now + '</b>?',
      () => {
        if (state.currency !== now) return
        other.forEach((l) => (l.priceCur = now))
        save()
      })
  }
  async function send(acc) {
    if (busy) return
    setBusy(true)
    try {
      const doc = await call('frappe.client.insert', { doc: QI.invoice(state, acc.creditTo) })
      state.lines = []
      state.mode = ''
      root.querySelectorAll('input[name=qi-mode]').forEach((r) => (r.checked = false))
      render()
      // Say it is saved before reloading: a failed reload must not look like a failed save.
      const saved = 'Saved ' + link(doc.name) + ': ' + esc(money(doc.grand_total, doc.currency)) + ', ' + (doc.is_paid ? 'paid' : 'debt') + '. Stock is updated.'
      say(saved, true)
      try {
        await pickSupplier()
        await refresh()
        render()
      } catch (e) { say(saved + ' The lists did not reload; refresh the page.', true) }
    } catch (e) { fail(e) }
    setBusy(false)
  }
  function setBusy(v) {
    busy = v
    $id('qi-save').disabled = v
  }
  const link = (name) => '<a href="/app/purchase-invoice/' + encodeURIComponent(name) + '">' + esc(name) + '</a>'

  // ---- money and history
  async function refresh() {
    const company = { company: QI.COMPANY, docstatus: 1 }
    const [bins, bought, debts, recent] = await Promise.all([
      getList('Bin', ['item_code', 'actual_qty'], { warehouse: QI.WAREHOUSE }),
      getList('Purchase Invoice', ['currency', '`tabPurchase Invoice Item`.item_code as item_code', '`tabPurchase Invoice Item`.rate as rate', '`tabPurchase Invoice Item`.conversion_factor as conversion_factor'],
        { ...company, is_return: 0 }, { order_by: '`tabPurchase Invoice`.creation desc', limit_page_length: 3000 }),
      getList('Purchase Invoice', ['name', 'supplier', 'posting_date', 'outstanding_amount', 'party_account_currency'],
        { ...company, outstanding_amount: ['>', 0] }, { order_by: 'posting_date asc' }),
      getList('Purchase Invoice', ['name', 'supplier', 'posting_date', 'grand_total', 'currency', 'outstanding_amount'],
        company, { order_by: 'creation desc', limit_page_length: 5 }),
    ])
    stock = new Map(bins.map((b) => [b.item_code, b.actual_qty]))
    prices = QI.lastPrices(bought)
    $id('qi-owed').innerHTML = '<div class="qi-chips">' + QI.owed(debts).map((o) => '<span class="qi-chip">' + esc(money(o.total, o.currency)) + '</span>').join('') + '</div>'
    $id('qi-debts').innerHTML = debts.map((d) => '<div class="qi-item"><div>' + esc(d.supplier) + '<small>' + link(d.name) + ' · ' + esc(d.posting_date) + '</small></div>' +
      '<div class="qi-amount">' + esc(money(d.outstanding_amount, d.party_account_currency)) + '</div>' +
      '<button type="button" class="qi-btn" data-pay="' + esc(d.name) + '" data-due="' + d.outstanding_amount + '" data-cur="' + esc(d.party_account_currency) + '">Mark paid</button></div>').join('') ||
      '<div class="qi-empty">No debts.</div>'
    $id('qi-recent').innerHTML = recent.map((d) => '<div class="qi-item"><div>' + esc(d.supplier) + '<small>' + link(d.name) + ' · ' + esc(d.posting_date) + '</small></div>' +
      '<div class="qi-amount">' + esc(money(d.grand_total, d.currency)) + (d.outstanding_amount > 0 ? '<small class="qi-owes">debt</small>' : '<small>paid</small>') + '</div></div>').join('') ||
      '<div class="qi-empty">Nothing yet.</div>'
  }

  function pay(name, due, cur) {
    if (busy) return say('Still saving. Press "Mark paid" again in a moment.', false)
    const fields = [{ fieldname: 'amount', fieldtype: 'Data', label: 'Amount paid (' + cur + ')', default: String(due), reqd: 1 }]
    if (cur === 'USD') fields.push({ fieldname: 'rate', fieldtype: 'Data', label: "Today's rate: 1 USD = UZS", reqd: 1 })
    const dialog = new frappe.ui.Dialog({
      title: 'Mark paid: ' + name,
      fields,
      primary_action_label: 'Save payment',
      primary_action: (values) => {
        const amount = QI.round2(QI.num(values.amount))
        const rate = cur === 'USD' ? QI.num(values.rate) : 1
        if (!(amount > 0) || amount > due) return frappe.show_alert({ message: 'Enter an amount between 0 and ' + due, indicator: 'red' })
        if (!(rate > 0)) return frappe.show_alert({ message: 'Enter the exchange rate', indicator: 'red' })
        dialog.hide()
        sendPayment(name, cur, amount, rate)
      },
    })
    dialog.show()
    if (cur === 'USD') cbuRate().then((r) => { if (r && !dialog.get_value('rate')) dialog.set_value('rate', String(r)) })
  }
  async function sendPayment(name, cur, amount, rate) {
    if (busy) return say('Something is still saving. Press "Mark paid" again in a moment.', false)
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
      const saved = esc('Payment of ' + money(amount, cur) + ' saved for ' + name + '.')
      say(saved, true)
      await refresh().catch(() => say(saved + ' The lists did not reload; refresh the page.', true))
    } catch (e) { fail(e) }
    setBusy(false)
  }

  // ---- wiring
  // The desk's keyboard shortcuts cannot see that the cursor is in a box in here.
  host.addEventListener('keydown', (e) => e.stopPropagation())
  host.addEventListener('input', (e) => {
    const t = e.target
    if (t.id === 'qi-search') return search()
    if (t.id === 'qi-rate') { state.rate = QI.num(t.value); return totals() }
    if (t.dataset.f) {
      const line = state.lines[t.dataset.i]
      line[t.dataset.f] = t.dataset.f === 'serials' ? QI.splitSerials(t.value) : QI.num(t.value)
      if (t.dataset.f === 'price') Object.assign(line, { auto: false, priceCur: state.currency })
      totals()
    }
  })
  host.addEventListener('change', (e) => {
    const t = e.target
    if (t.id === 'qi-supplier') pickSupplier().catch(fail)
    if (t.name === 'qi-currency') setCurrency(t.value)
    if (t.name === 'qi-mode') state.mode = t.value
    if (t.id === 'qi-file' && t.files[0]) { upload(t.files[0]); t.value = '' }
  })
  host.addEventListener('click', (e) => {
    const t = e.target.closest('button')
    if (!t) return
    if (t.id === 'qi-save') save()
    else if (t.id === 'qi-new-supplier') newSupplier()
    else if (t.dataset.code) add(t.dataset.code)
    else if (t.dataset.step) {
      const line = state.lines[t.dataset.i]
      line.qty = QI.step(line.qty, Number(t.dataset.step))
      host.querySelector('input[data-f=qty][data-i="' + t.dataset.i + '"]').value = line.qty
      totals()
    } else if (t.dataset.remove) { state.lines.splice(Number(t.dataset.remove), 1); render() }
    else if (t.dataset.pay) pay(t.dataset.pay, Number(t.dataset.due), t.dataset.cur)
  })

  if (!window.XLSX && !document.querySelector('script[data-qi-xlsx]')) {
    const script = document.createElement('script')
    script.src = '/files/quick-import-xlsx.js'
    script.dataset.qiXlsx = '1'
    document.head.appendChild(script)
  }

  render()
  ;(async () => {
    items = await getList('Item', ['name', 'item_name', 'image', 'has_serial_no', 'serial_no_series', 'last_purchase_rate'], { disabled: 0, is_stock_item: 1, has_variants: 0 }, { order_by: 'item_name asc' })
    itemByName = new Map(items.map((i) => [i.name, i]))
    await refresh()
    QI.reprice(state.lines, prices, state.currency)
    render()
    await loadSuppliers()
    search()
    const rate = await cbuRate()
    if (rate && !$id('qi-rate').value) { $id('qi-rate').value = rate; state.rate = rate; totals() }
  })().catch(fail)
}
