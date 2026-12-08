// node make-sample.cjs <path to xlsx.full.min.js> <out.xlsx> SKU1 SKU2
const [lib, out, ...skus] = process.argv.slice(2)
const XLSX = require(require('path').resolve(lib))
const rows = [['sku', 'qty', 'price', 'serials'], ...skus.map((s, i) => [s, (i + 1) * 5, (i + 1) * 100000, ''])]
const sheet = XLSX.utils.aoa_to_sheet(rows)
sheet['!cols'] = [{ wch: 24 }, { wch: 8 }, { wch: 14 }, { wch: 30 }]
const book = XLSX.utils.book_new()
XLSX.utils.book_append_sheet(book, sheet, 'import')
require('fs').writeFileSync(out, XLSX.write(book, { type: 'buffer', bookType: 'xlsx' }))
