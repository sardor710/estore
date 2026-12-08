import { prisma } from '@/lib/db'
import { locales, type Locale } from '@/i18n/routing'
import { getActiveBanners, type PublicBanner } from '@/lib/banners'
import { getNavCategories, getNewArrivals, getSaleProducts, toCard, type CardProduct, type CategoryNode } from '@/lib/catalog'
import { loadPricer } from '@/lib/promotions'
import { storefrontWhere } from '@/lib/visibility'
import type { L10n } from '@/lib/localized'
import { logActivity } from '@/lib/admin/activity'
import type { Staff } from '@/lib/admin/session'
import { DEFAULT_HOMEPAGE, HEADING_MAX, MAX_PICKS, SECTION_IDS, type HomepageConfig, type SectionId } from './homepage-shared'

const KEY = 'homepage'
const CAROUSEL_MAX = 12

const isSection = (v: unknown): v is SectionId => (SECTION_IDS as readonly unknown[]).includes(v)
const idList = (v: unknown): number[] =>
  Array.isArray(v) ? [...new Set(v.filter((x): x is number => Number.isInteger(x) && (x as number) > 0))] : []

/** Anything stored or submitted -> a complete, well-formed config. */
function normalize(raw: unknown): HomepageConfig {
  const o = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>
  const order = [...new Set(Array.isArray(o.order) ? o.order.filter(isSection) : [])]
  const headings: HomepageConfig['headings'] = {}
  const rawHeadings = (o.headings && typeof o.headings === 'object' ? o.headings : {}) as Record<string, unknown>
  for (const id of SECTION_IDS) {
    const h = rawHeadings[id] as Record<string, unknown> | undefined
    const out: L10n = {}
    for (const l of locales) {
      const x = h?.[l]
      if (typeof x === 'string' && x.trim()) out[l] = x.trim().slice(0, HEADING_MAX)
    }
    if (Object.keys(out).length) headings[id] = out
  }
  return {
    order: [...order, ...SECTION_IDS.filter((id) => !order.includes(id))],
    hidden: [...new Set(Array.isArray(o.hidden) ? o.hidden.filter(isSection) : [])],
    headings,
    categoryIds: Array.isArray(o.categoryIds) ? idList(o.categoryIds) : null,
    topIds: idList(o.topIds).slice(0, MAX_PICKS),
    pinnedDiscountIds: idList(o.pinnedDiscountIds).slice(0, MAX_PICKS),
  }
}

export async function getHomepageConfig(): Promise<HomepageConfig> {
  const row = await prisma.setting.findUnique({ where: { key: KEY } })
  if (!row) return DEFAULT_HOMEPAGE
  try {
    return normalize(JSON.parse(row.value))
  } catch {
    return DEFAULT_HOMEPAGE
  }
}

export async function saveHomepageConfig(input: HomepageConfig, actor: Staff): Promise<{ ok: true }> {
  const c = normalize(input)
  const [cats, products] = await Promise.all([
    prisma.category.findMany({ select: { id: true } }),
    prisma.product.findMany({ where: { id: { in: [...c.topIds, ...c.pinnedDiscountIds] } }, select: { id: true } }),
  ])
  const catIds = new Set(cats.map((x) => x.id))
  const productIds = new Set(products.map((x) => x.id))
  const clean: HomepageConfig = {
    ...c,
    categoryIds: c.categoryIds?.filter((id) => catIds.has(id)) ?? null,
    topIds: c.topIds.filter((id) => productIds.has(id)),
    pinnedDiscountIds: c.pinnedDiscountIds.filter((id) => productIds.has(id)),
  }
  const value = JSON.stringify(clean)
  await prisma.setting.upsert({ where: { key: KEY }, create: { key: KEY, value }, update: { value } })
  await logActivity(actor, 'update', 'homepage', null, 'Saved homepage settings')
  return { ok: true }
}

export type HomeSection = { heading: string } & (
  | { id: 'banners'; banners: PublicBanner[] }
  | { id: 'categories'; categories: CategoryNode[] }
  | { id: 'top' | 'arrivals' | 'discounts'; products: CardProduct[] }
)

/** The chosen products that are still on sale to customers, in the chosen order. */
async function picked(ids: number[]): Promise<CardProduct[]> {
  if (!ids.length) return []
  const [rows, price] = await Promise.all([
    prisma.product.findMany({ where: { ...storefrontWhere(), id: { in: ids } }, include: { variants: true } }),
    loadPricer(),
  ])
  const byId = new Map(rows.map((r) => [r.id, r]))
  return ids.flatMap((id) => {
    const r = byId.get(id)
    return r ? [toCard(r, price)] : []
  })
}

async function chosenCategories(ids: number[] | null): Promise<CategoryNode[]> {
  const tree = await getNavCategories()
  if (ids === null) return tree
  const byId = new Map<number, CategoryNode>()
  const walk = (n: CategoryNode) => {
    byId.set(n.id, n)
    n.children.forEach(walk)
  }
  tree.forEach(walk)
  return ids.flatMap((id) => byId.get(id) ?? [])
}

/** Visible, non-empty homepage sections in the configured order. */
export async function getHomepageSections(locale: Locale): Promise<HomeSection[]> {
  const config = await getHomepageConfig()
  const shown = config.order.filter((id) => !config.hidden.includes(id))
  const sections = await Promise.all(
    shown.map(async (id): Promise<HomeSection | null> => {
      const heading = config.headings[id]?.[locale] ?? ''
      // The hero has built-in slides and "new arrivals" its own empty message: both are always rendered.
      if (id === 'banners') return { id, heading, banners: await getActiveBanners(locale) }
      if (id === 'arrivals') return { id, heading, products: await getNewArrivals(8) }
      if (id === 'categories') {
        const categories = await chosenCategories(config.categoryIds)
        return categories.length ? { id, heading, categories } : null
      }
      let products: CardProduct[]
      if (id === 'top') products = await picked(config.topIds)
      else {
        const sale = await getSaleProducts()
        const byId = new Map(sale.map((p) => [p.id, p]))
        const pinned = config.pinnedDiscountIds.flatMap((x) => byId.get(x) ?? [])
        products = [...pinned, ...sale.filter((p) => !config.pinnedDiscountIds.includes(p.id))].slice(0, CAROUSEL_MAX)
      }
      return products.length ? { id, heading, products } : null
    }),
  )
  return sections.filter((s): s is HomeSection => s !== null)
}
