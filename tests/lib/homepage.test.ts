import { describe, it, expect } from 'vitest'
import { prisma } from '@/lib/db'
import { getHomepageConfig, getHomepageSections, saveHomepageConfig } from '@/lib/homepage'
import { DEFAULT_HOMEPAGE } from '@/lib/homepage-shared'

const staff = { id: 0, email: 'a@b.uz', name: 'A', role: 'ADMIN' as const }

async function product(slug: string, categoryId: number, over: { status?: string; compareAt?: number } = {}) {
  return prisma.product.create({
    data: { slug, categoryId, status: over.status ?? 'PUBLISHED', title: { en: slug }, subtitle: {}, shortSpec: {}, descriptionHtml: {}, sections: [], highlights: [], inTheBox: [], faq: [], specs: [], images: [], reviewed: {}, variants: { create: [{ sku: slug, name: {}, priceUzs: 100, compareAtUzs: over.compareAt ?? null }] } },
  })
}

async function seed() {
  const audio = await prisma.category.create({ data: { slug: 'audio', name: { en: 'Audio' }, sortOrder: 1 } })
  const buds = await prisma.category.create({ data: { slug: 'buds', name: { en: 'Buds' }, parentId: audio.id } })
  const power = await prisma.category.create({ data: { slug: 'power', name: { en: 'Power' }, sortOrder: 2 } })
  const a = await product('a', audio.id)
  const b = await product('b', audio.id)
  const sale = await product('sale', power.id, { compareAt: 200 })
  const sale2 = await product('sale2', power.id, { compareAt: 200 })
  const draft = await product('draft', power.id, { status: 'DRAFT' })
  return { audio, buds, power, a, b, sale, sale2, draft }
}

const ids = (s: Awaited<ReturnType<typeof getHomepageSections>>) => s.map((x) => x.id)
const pick = (s: Awaited<ReturnType<typeof getHomepageSections>>, id: string) => {
  const x = s.find((y) => y.id === id)!
  return 'products' in x ? x.products.map((p) => p.slug) : 'categories' in x ? x.categories.map((c) => c.slug) : []
}

describe('homepage configuration', () => {
  it('unconfigured: today’s content; empty carousels are omitted', async () => {
    const { audio, power } = await seed()
    await prisma.variant.updateMany({ data: { compareAtUzs: null } })
    const s = await getHomepageSections('en')
    expect(ids(s)).toEqual(['banners', 'categories', 'arrivals'])
    expect(pick(s, 'categories')).toEqual([audio.slug, power.slug])
    expect(s.every((x) => x.heading === '')).toBe(true)
  })

  it('applies order, visibility, headings, chosen categories and hand-picked products', async () => {
    const t = await seed()
    const r = await saveHomepageConfig(
      { ...DEFAULT_HOMEPAGE, order: ['top', 'categories', 'banners', 'arrivals', 'discounts'], hidden: ['arrivals'], headings: { top: { en: ' Best ', ru: '' } }, categoryIds: [t.power.id, t.buds.id], topIds: [t.b.id, t.a.id], pinnedDiscountIds: [t.sale.id] },
      staff,
    )
    expect(r).toEqual({ ok: true })
    const s = await getHomepageSections('en')
    expect(ids(s)).toEqual(['top', 'categories', 'banners', 'discounts'])
    expect(s[0].heading).toBe('Best')
    expect((await getHomepageSections('uz'))[0].heading).toBe('')
    expect(pick(s, 'top')).toEqual(['b', 'a'])
    expect(pick(s, 'categories')).toEqual(['power', 'buds'])
    expect(pick(s, 'discounts')).toEqual(['sale', 'sale2'])
    expect(await prisma.activityLog.count({ where: { entity: 'homepage' } })).toBe(1)
  })

  it('skips deleted, draft and not-on-sale picks instead of failing', async () => {
    const t = await seed()
    await prisma.setting.create({
      data: { key: 'homepage', value: JSON.stringify({ topIds: [99999, t.draft.id, t.a.id], categoryIds: [99999, t.power.id], pinnedDiscountIds: [t.a.id, t.sale2.id] }) },
    })
    const s = await getHomepageSections('en')
    expect(pick(s, 'top')).toEqual(['a'])
    expect(pick(s, 'categories')).toEqual(['power'])
    expect(pick(s, 'discounts')).toEqual(['sale2', 'sale'])
  })

  it('falls back to the defaults on a corrupt value', async () => {
    await prisma.setting.create({ data: { key: 'homepage', value: '{nope' } })
    expect(await getHomepageConfig()).toEqual(DEFAULT_HOMEPAGE)
  })

  it('drops unknown ids, sections and duplicates on save', async () => {
    const t = await seed()
    await saveHomepageConfig({ ...DEFAULT_HOMEPAGE, order: ['top', 'top', 'zzz' as never], topIds: [t.a.id, t.a.id, 12345], categoryIds: [12345, t.audio.id] }, staff)
    const c = await getHomepageConfig()
    expect(c.order).toEqual(['top', 'banners', 'categories', 'arrivals', 'discounts'])
    expect(c.topIds).toEqual([t.a.id])
    expect(c.categoryIds).toEqual([t.audio.id])
  })
})
