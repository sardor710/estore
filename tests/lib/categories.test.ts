import { describe, it, expect } from 'vitest'
import { prisma } from '@/lib/db'
import { createCategory, deleteCategory, moveCategory, setExtraCategory, setMainCategory, updateCategory, type CategoryInput } from '@/lib/admin/categories'
import { baselineOf, bulkAction, duplicateProduct, updateProduct } from '@/lib/admin/products'
import { loadEditorProduct } from '@/lib/admin/product-view'
import { getCategoryPage } from '@/lib/catalog'
import { queryProducts } from '@/lib/admin/product-list'
import { loadPricer } from '@/lib/promotions'

const staff = { id: 0, email: 'a@b.uz', name: 'A', role: 'ADMIN' as const }
const cat = (slug: string, parentId: number | null = null, sortOrder = 0) => prisma.category.create({ data: { slug, name: { en: slug }, parentId, sortOrder } })
const input = (over: Partial<CategoryInput> = {}): CategoryInput => ({ slug: 'x', name: { en: 'x' }, parentId: null, sortOrder: 0, template: 'SIMPLE', ...over })
const product = (slug: string, categoryId: number) =>
  prisma.product.create({
    data: { slug, categoryId, status: 'PUBLISHED', title: { en: slug }, subtitle: {}, shortSpec: {}, descriptionHtml: {}, sections: [], highlights: [], inTheBox: [], faq: [], specs: [], images: [], reviewed: {}, variants: { create: [{ sku: slug, name: {}, priceUzs: 100 }] } },
  })
const extras = async (productId: number) => (await prisma.productCategory.findMany({ where: { productId }, orderBy: { categoryId: 'asc' } })).map((x) => x.categoryId)

describe('category rules', () => {
  it('allows two levels only', async () => {
    const top = await cat('top')
    const sub = await cat('sub', top.id)
    const other = await cat('other')
    expect(await createCategory(input({ slug: 'third', parentId: sub.id }))).toMatchObject({ ok: false, errors: { parentId: expect.any(String) } })
    expect(await updateCategory(top.id, input({ slug: 'top', parentId: other.id }))).toMatchObject({ ok: false, errors: { parentId: expect.any(String) } })
    expect(await updateCategory(sub.id, input({ slug: 'sub', parentId: other.id }))).toMatchObject({ ok: true })
  })

  it('refuses to delete a category with subcategories or products (main or extra)', async () => {
    const top = await cat('top')
    const sub = await cat('sub', top.id)
    const main = await cat('main')
    const p = await product('p', main.id)
    expect(await deleteCategory(top.id)).toMatchObject({ ok: false, error: expect.stringMatching(/subcategor/i) })
    expect(await deleteCategory(main.id)).toMatchObject({ ok: false, error: expect.stringMatching(/product/i) })
    await setExtraCategory(p.id, sub.id, true)
    expect(await deleteCategory(sub.id)).toMatchObject({ ok: false, error: expect.stringMatching(/product/i) })
    await setExtraCategory(p.id, sub.id, false)
    expect(await deleteCategory(sub.id)).toEqual({ ok: true })
  })

  it('removes a deleted category from promotions, switching off an emptied one', async () => {
    const a = await cat('a')
    const b = await cat('b')
    const one = await prisma.promotion.create({ data: { name: 'one', kind: 'PERCENT', value: 10, targetType: 'CATEGORY', targetIds: [a.id] } })
    const two = await prisma.promotion.create({ data: { name: 'two', kind: 'PERCENT', value: 10, targetType: 'CATEGORY', targetIds: [a.id, b.id] } })
    await deleteCategory(a.id)
    expect(await prisma.promotion.findUniqueOrThrow({ where: { id: one.id } })).toMatchObject({ targetIds: [], enabled: false })
    expect(await prisma.promotion.findUniqueOrThrow({ where: { id: two.id } })).toMatchObject({ targetIds: [b.id], enabled: true })
  })

  it('moves a category among its siblings only', async () => {
    const a = await cat('a', null, 0)
    const b = await cat('b', null, 0)
    const child = await cat('c', a.id, 0)
    await moveCategory(b.id, -1)
    const top = await prisma.category.findMany({ where: { parentId: null }, orderBy: [{ sortOrder: 'asc' }, { id: 'asc' }] })
    expect(top.map((c) => c.slug)).toEqual(['b', 'a'])
    expect((await prisma.category.findUniqueOrThrow({ where: { id: child.id } })).sortOrder).toBe(0)
  })
})

describe('main and extra categories', () => {
  it('never keeps the main category as an extra, and bumps the product', async () => {
    const a = await cat('a')
    const b = await cat('b')
    const p = await product('p', a.id)
    await setExtraCategory(p.id, a.id, true)
    expect(await extras(p.id)).toEqual([])
    await setExtraCategory(p.id, b.id, true)
    await setExtraCategory(p.id, b.id, true)
    expect(await extras(p.id)).toEqual([b.id])
    await setMainCategory(p.id, b.id)
    expect(await extras(p.id)).toEqual([])
    const row = await prisma.product.findUniqueOrThrow({ where: { id: p.id } })
    expect(row.categoryId).toBe(b.id)
    expect(row.updatedAt.getTime()).toBeGreaterThan(p.updatedAt.getTime())
    expect(await setExtraCategory(p.id, 9999, true)).toMatchObject({ ok: false })
  })

  it('bulk "set category" drops the matching extra', async () => {
    const a = await cat('a')
    const b = await cat('b')
    const p = await product('p', a.id)
    await setExtraCategory(p.id, b.id, true)
    await bulkAction([p.id], { type: 'setCategory', value: b.id }, staff)
    expect(await extras(p.id)).toEqual([])
  })

  it('the product editor saves extras (deduplicated, main removed) and a copy keeps them', async () => {
    const a = await cat('a')
    const b = await cat('b')
    const p = await product('p', a.id)
    const save = async (extraCategoryIds: number[]) => updateProduct(p.id, { ...(await loadEditorProduct(p.id))!.input, extraCategoryIds }, await baselineOf(p.id))
    expect(await save([b.id, b.id, a.id])).toEqual({ ok: true })
    expect(await extras(p.id)).toEqual([b.id])
    expect((await loadEditorProduct(p.id))!.input.extraCategoryIds).toEqual([b.id])
    expect(await save([b.id, 9999])).toMatchObject({ ok: false, errors: { categoryId: expect.any(String) } })
    expect(await extras(await duplicateProduct(p.id, staff))).toEqual([b.id])
  })

  it('lists a product in both categories once; price rules follow the main one only', async () => {
    const a = await cat('a')
    const sub = await cat('sub', a.id)
    const b = await cat('b')
    const p = await product('p', a.id)
    await setExtraCategory(p.id, sub.id, true)
    await setExtraCategory(p.id, b.id, true)
    await prisma.promotion.create({ data: { name: 'b-sale', kind: 'PERCENT', value: 50, targetType: 'CATEGORY', targetIds: [b.id] } })
    for (const slug of ['a', 'sub', 'b']) expect((await getCategoryPage(slug))!.products.map((x) => x.id)).toEqual([p.id])
    expect((await getCategoryPage('b'))!.products[0].minPriceUzs).toBe(100)
    const price = await loadPricer()
    expect(price({ priceUzs: 100, product: { id: p.id, categoryId: a.id, brandId: null } }).priceUzs).toBe(100)
    expect((await queryProducts({ categoryId: b.id })).rows.map((r) => r.id)).toEqual([p.id])
  })
})
