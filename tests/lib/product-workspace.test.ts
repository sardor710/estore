import { describe, it, expect, afterEach } from 'vitest'
import { prisma } from '@/lib/db'
import { createProduct, deleteVariant, duplicateProduct, publishProduct, updateProduct, updateVariantQuick } from '@/lib/admin/products'
import { rowToInput } from '@/lib/admin/product-view'
import { parseListParams, listParamsToQuery, queryProducts, querySkus } from '@/lib/admin/product-list'
import { getErpStatus } from '@/lib/erp/status'
import { ensureErpItems } from '@/lib/erp/items'
import { setErpFetch } from '@/lib/erp/client'
import { installFakeErp } from './erp-fake'

const staff = { id: 0, email: 'a@b.uz', name: 'A', role: 'ADMIN' as const }
const saved = { ...process.env }
afterEach(() => {
  setErpFetch(null)
  process.env = { ...saved }
})

const category = (slug = 'c') => prisma.category.create({ data: { slug, name: { en: slug.toUpperCase() } } })
async function product(slug: string, categoryId: number, variants: { sku: string; price?: number; stock?: number; erp?: boolean }[], status = 'PUBLISHED') {
  return prisma.product.create({
    data: {
      slug, categoryId, status, title: { en: slug }, subtitle: {}, shortSpec: {}, descriptionHtml: {}, sections: [], highlights: [], inTheBox: [], faq: [], specs: [], reviewed: {},
      images: ['https://img/a.jpg', 'https://img/b.jpg'],
      variants: { create: variants.map((v, i) => ({ sku: v.sku, name: { en: v.sku }, priceUzs: v.price ?? 100, stock: v.stock ?? 5, sortOrder: i, erpLinkedAt: v.erp ? new Date() : null })) },
    },
    include: { variants: { orderBy: { sortOrder: 'asc' } } },
  })
}

describe('adding a product by hand', () => {
  it('creates a draft with one SKU, held back from ERP until published', async () => {
    const erp = installFakeErp()
    erp.add('Item Group', { name: 'Zanko', item_group_name: 'Zanko', parent_item_group: 'All', is_group: 1 })
    const c = await category()
    const r = await createProduct({ title: { en: 'My Hub 7-in-1' }, brandId: null, categoryId: c.id, sku: ' HUB-1 ' }, staff)
    expect(r.ok).toBe(true)
    const id = (r as { id: number }).id
    const row = await prisma.product.findUniqueOrThrow({ where: { id }, include: { variants: true } })
    expect(row).toMatchObject({ status: 'DRAFT', erpHold: true, slug: 'my-hub-7-in-1' })
    expect(row.variants).toMatchObject([{ sku: 'HUB-1', priceUzs: 0, stock: 0 }])
    expect((await ensureErpItems({})).created).toBe(0)
    expect((await ensureErpItems({ all: true })).created).toBe(0)
    expect((await getErpStatus()).unlinked).toBe(0)

    await prisma.variant.update({ where: { id: row.variants[0].id }, data: { priceUzs: 5000 } })
    expect(await publishProduct(id)).toEqual({ ok: true })
    expect((await getErpStatus()).unlinked).toBe(1)
    expect((await ensureErpItems({})).created).toBe(1)
  })

  it('reports what is wrong and creates nothing; a copy is held too', async () => {
    const c = await category()
    const p = await product('taken', c.id, [{ sku: 'T1' }])
    const r = await createProduct({ title: {}, brandId: 999, categoryId: 999, sku: 'T1' }, staff)
    expect(r).toMatchObject({ ok: false, errors: { title: expect.any(String), categoryId: expect.any(String), brandId: expect.any(String), sku: expect.any(String) } })
    expect(await prisma.product.count()).toBe(1)
    const copy = await duplicateProduct(p.id, staff)
    expect((await prisma.product.findUniqueOrThrow({ where: { id: copy } })).erpHold).toBe(true)
  })
})

describe('ERP visibility and SKU codes', () => {
  it('refuses a hand-typed SKU that differs only in letter case (ERP treats them as one item)', async () => {
    const c = await category()
    await product('p', c.id, [{ sku: 'AB-1' }])
    const r = await createProduct({ title: { en: 'Other' }, brandId: null, categoryId: c.id, sku: 'ab-1' }, staff)
    expect(r).toMatchObject({ ok: false, errors: { sku: expect.any(String) } })
  })

  it('shows why SKUs are not reaching ERP, and clears it once they do', async () => {
    const erp = installFakeErp()
    erp.add('Item Group', { name: 'Zanko', item_group_name: 'Zanko', parent_item_group: 'All', is_group: 1 })
    const c = await category('fresh')
    await product('p', c.id, [{ sku: 'W1' }, { sku: 'W2' }])
    erp.intercept = (m, path) => (m === 'POST' && path === '/api/resource/Item Group' ? new Response(JSON.stringify({ exc_type: 'NameError' }), { status: 417 }) : null)
    await ensureErpItems({})
    expect((await getErpStatus()).itemErrors).toMatchObject({ count: 2, examples: [{ sku: 'W1', error: expect.stringContaining('item group') }, { sku: 'W2' }] })
    erp.intercept = null
    await ensureErpItems({})
    expect((await getErpStatus()).itemErrors).toBeNull()
  })
})

describe('review follow-ups', () => {
  it('clears the ERP refusal note when nothing is left to send', async () => {
    await prisma.setting.create({ data: { key: 'erp.itemErrors', value: JSON.stringify({ count: 1, examples: [] }) } })
    installFakeErp()
    await ensureErpItems({})
    expect((await getErpStatus()).itemErrors).toBeNull()
  })

  it('the full editor refuses a SKU another product has in other letter case', async () => {
    const c = await category()
    await product('a', c.id, [{ sku: 'AB-1' }])
    const b = await product('b', c.id, [{ sku: 'ZZ-9' }], 'DRAFT')
    const input = rowToInput(await prisma.product.findUniqueOrThrow({ where: { id: b.id }, include: { variants: true, extraCategories: true } }))
    input.variants[0].sku = 'ab-1'
    const row = await prisma.product.findUniqueOrThrow({ where: { id: b.id }, include: { variants: true } })
    const r = await updateProduct(b.id, input, { updatedAt: row.updatedAt.toISOString(), stock: Object.fromEntries(row.variants.map((v) => [v.id, v.stock])) })
    expect(JSON.stringify(r)).toContain('used by another product')
  })

  it('deletes a SKU that only appears in finished orders', async () => {
    const c = await category()
    const [a] = (await product('p', c.id, [{ sku: 'A' }, { sku: 'B' }])).variants
    await prisma.order.create({ data: { number: 2, name: 'n', phone: '+998', region: 'r', address: 'a', locale: 'uz', totalUzs: 100, status: 'DELIVERED', lines: { create: [{ variantId: a.id, sku: 'A', productTitle: 'p', variantName: 'A', priceUzs: 100, qty: 1 }] } } })
    expect(await deleteVariant(a.id, staff)).toEqual({ ok: true })
  })
})

describe('SKU quick edit and delete', () => {
  it('saves the fields; ERP-linked price and stock are refused, old price is not', async () => {
    const c = await category()
    const p = await product('p', c.id, [{ sku: 'A' }, { sku: 'E', erp: true }])
    const [a, e] = p.variants
    expect(await updateVariantQuick(a.id, { priceUzs: 200, compareAtUzs: 300, stock: 2, colorHex: '#000000', imageIndex: 1 }, { priceUzs: 100, stock: 5 }, staff)).toEqual({ ok: true })
    expect(await prisma.variant.findUniqueOrThrow({ where: { id: a.id } })).toMatchObject({ priceUzs: 200, compareAtUzs: 300, stock: 2, colorHex: '#000000', imageIndex: 1 })
    process.env.ERP_ENABLED = '1'
    expect(await updateVariantQuick(e.id, { priceUzs: 1 }, {}, staff)).toEqual({ ok: false, error: 'ERP_MANAGED' })
    expect(await updateVariantQuick(e.id, { stock: 1 }, {}, staff)).toEqual({ ok: false, error: 'ERP_MANAGED' })
    expect(await updateVariantQuick(e.id, { compareAtUzs: 900 }, {}, staff)).toEqual({ ok: true })
  })

  it('refuses stale, invalid and out-of-range values', async () => {
    const c = await category()
    const a = (await product('p', c.id, [{ sku: 'A' }])).variants[0]
    expect(await updateVariantQuick(a.id, { stock: 1 }, { stock: 4 }, staff)).toEqual({ ok: false, error: 'STALE' })
    for (const patch of [{ stock: -1 }, { priceUzs: 0 }, { colorHex: 'red' }, { imageIndex: 2 }, { compareAtUzs: -5 }]) {
      expect((await updateVariantQuick(a.id, patch, {}, staff)).ok).toBe(false)
    }
  })

  it('does not delete a SKU in an open order or the last SKU of a live product', async () => {
    const c = await category()
    const p = await product('p', c.id, [{ sku: 'A' }, { sku: 'B' }])
    const [a, b] = p.variants
    await prisma.order.create({ data: { number: 1, name: 'n', phone: '+998', region: 'r', address: 'a', locale: 'uz', totalUzs: 100, status: 'NEW', lines: { create: [{ variantId: a.id, sku: 'A', productTitle: 'p', variantName: 'A', priceUzs: 100, qty: 1 }] } } })
    expect(await deleteVariant(a.id, staff)).toMatchObject({ ok: false, error: expect.stringMatching(/open order/) })
    expect(await deleteVariant(b.id, staff)).toEqual({ ok: true })
    await prisma.order.updateMany({ data: { status: 'CANCELLED' } })
    expect(await deleteVariant(a.id, staff)).toMatchObject({ ok: false, error: expect.stringMatching(/last/) })
  })
})

describe('list data', () => {
  it('gives category path, extras and a per-SKU view with per-SKU filters', async () => {
    const top = await category('audio')
    const sub = await prisma.category.create({ data: { slug: 'buds', name: { en: 'Buds' }, parentId: top.id } })
    const other = await category('gifts')
    const p = await product('p', sub.id, [{ sku: 'IN', stock: 50, price: 100 }, { sku: 'OUT', stock: 0, price: 900 }])
    await prisma.productCategory.create({ data: { productId: p.id, categoryId: other.id } })
    const row = (await queryProducts({})).rows[0]
    expect(row.categoryPath).toBe('AUDIO › Buds')
    expect(row.extraCategories).toEqual(['GIFTS'])
    expect((await querySkus({})).rows.map((r) => r.variant.sku)).toEqual(['IN', 'OUT'])
    expect((await querySkus({ stock: 'out' })).rows.map((r) => r.variant.sku)).toEqual(['OUT'])
    expect((await querySkus({ priceMax: 500 })).rows.map((r) => r.variant.sku)).toEqual(['IN'])
    expect((await querySkus({ q: 'out' })).rows.map((r) => r.variant.sku)).toEqual(['OUT'])
    expect((await querySkus({ q: 'p' })).total).toBe(2)
    expect(listParamsToQuery(parseListParams({ view: 'skus' }))).toBe('view=skus')
    expect(parseListParams({ view: 'x' })).toEqual({})
  })
})
