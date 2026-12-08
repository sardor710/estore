import { describe, it, expect } from 'vitest'
import { prisma } from '@/lib/db'
import { editedValue, isHtml, plainToHtml } from '@/lib/rich-text'
import { baselineOf, updateProduct, type ProductInput } from '@/lib/admin/products'
import { getProductBySlug } from '@/lib/catalog'

const PLAIN = 'charges in <2 h & more\nsecond line'

describe('rich text format', () => {
  it('tells HTML from plain text that merely contains < and &', () => {
    expect(isHtml(PLAIN)).toBe(false)
    expect(isHtml('a <b c')).toBe(false)
    expect(isHtml('<p>a</p>')).toBe(true)
    expect(isHtml('line<br>line')).toBe(true)
  })
  it('seeds the editor from plain text without losing characters or line breaks', () => {
    expect(plainToHtml('a<b\nc\n\nd')).toBe('<p>a&lt;b<br>c</p><p>d</p>')
    expect(plainToHtml('')).toBe('')
    expect(plainToHtml('<p>x</p>')).toBe('<p>x</p>')
  })
  it('keeps the stored string until the editor content really changes', () => {
    expect(editedValue(PLAIN, '<p>seed</p>', '<p>seed</p>')).toBe(PLAIN)
    expect(editedValue(PLAIN, '<p>seed</p>', '<p>new</p>')).toBe('<p>new</p>')
  })
})

describe('rich section and FAQ storage', () => {
  async function product(): Promise<{ id: number; input: ProductInput }> {
    const c = await prisma.category.create({ data: { slug: 'c', name: { en: 'C' } } })
    const p = await prisma.product.create({
      data: { slug: 'rich', categoryId: c.id, status: 'PUBLISHED', title: { en: 'T' }, subtitle: {}, shortSpec: {}, descriptionHtml: {}, sections: [], highlights: [], inTheBox: [], faq: [], specs: [], images: [], reviewed: {}, variants: { create: [{ sku: 'R1', name: {}, priceUzs: 10 }] } },
      include: { variants: true },
    })
    const v = p.variants[0]
    return {
      id: p.id,
      input: {
        slug: p.slug, categoryId: c.id, templateOverride: null, brandId: null, badge: null,
        title: { en: 'T' }, subtitle: {}, shortSpec: {}, descriptionHtml: {}, sections: [], highlights: [], inTheBox: [], faq: [], specs: [],
        images: [], reviewed: { uz: false, ru: false }, seoTitle: {}, seoDescription: {},
        variants: [{ id: v.id, sku: v.sku, name: {}, priceUzs: v.priceUzs, compareAtUzs: null, stock: v.stock, colorHex: null, imageIndex: null }],
      },
    }
  }

  it('sanitizes HTML on save and leaves plain text byte-identical', async () => {
    const { id, input } = await product()
    const bad = '<p onclick="x">a<script>1</script></p>'
    const r = await updateProduct(id, { ...input, sections: [{ heading: { en: 'h' }, body: { en: bad, ru: PLAIN } }], faq: [{ q: { en: 'q' }, a: { en: bad, uz: PLAIN } }] }, await baselineOf(id))
    expect(r).toEqual({ ok: true })
    const row = await prisma.product.findUniqueOrThrow({ where: { id } })
    expect(row.sections).toEqual([{ heading: { en: 'h' }, body: { en: '<p>a</p>', ru: PLAIN } }])
    expect(row.faq).toEqual([{ q: { en: 'q' }, a: { en: '<p>a</p>', uz: PLAIN } }])
  })

  it('sanitizes again on read, whoever wrote the row', async () => {
    const { id } = await product()
    await prisma.product.update({ where: { id }, data: { sections: [{ heading: {}, body: { en: '<p>ok<img src=x onerror=alert(1)></p>' } }], faq: [{ q: { en: 'q' }, a: { en: '<p><a href="javascript:1">l</a></p>' } }] } })
    const d = await getProductBySlug('rich')
    expect(d!.sections[0].body.en).toBe('<p>ok</p>')
    expect(d!.faq[0].a.en).not.toContain('javascript')
  })
})
