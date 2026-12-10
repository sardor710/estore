import { prisma } from '@/lib/db'
import { parseYouTube, type YouTubeVideo } from '@/lib/video'
import { isSellable, storefrontWhere } from '@/lib/visibility'
import type { Locale } from '@/i18n/routing'
import type { L10n } from '@/lib/localized'
import { loadPricer, type Pricer } from '@/lib/promotions'
import { isHtml } from '@/lib/rich-text'
import { sanitizeHtml } from '@/lib/sanitize'

export type TemplateKind = 'SIMPLE' | 'DETAILED'
export type SortKey = 'new' | 'price-asc' | 'price-desc'

export type SpecItem = { label: string; value: string; valueL10n?: L10n }
export type SpecGroup = { group: string; items: SpecItem[] }
/**
 * Imported items carry `sourceKey` (their identity on the source page, used by re-import) and may be `hidden`
 * by the admin (hidden instead of deleted, so re-import does not bring them back).
 */
type SourceFields = { sourceKey?: string; hidden?: boolean }
/** `layout: 'banner'` = full-width overview image (imported from anker.com) instead of the image/text row. */
export type Section = { heading: L10n; body: L10n; image?: string; imageMobile?: string; layout?: 'banner' } & SourceFields
export type Highlight = { icon?: string; title: L10n; value?: string }
export type FaqItem = { q: L10n; a: L10n } & SourceFields

export type CategoryNode = {
  id: number
  slug: string
  name: L10n
  template: TemplateKind
  sortOrder: number
  children: CategoryNode[]
}

export type CardProduct = {
  id: number
  slug: string
  title: L10n
  shortSpec: L10n
  badge: string | null
  image: string | null
  /** First few product photos (image = images[0]) so the card can switch photos in place */
  images: string[]
  /** Effective (after promotion) price of the cheapest variant */
  minPriceUzs: number
  /** Original price when a promotion applies, else the cheapest variant's compare-at when it is a real discount */
  compareAtUzs: number | null
  hasMultiplePrices: boolean
  inStock: boolean
  /** Id of the first in-stock variant (cheapest first); null when sold out */
  quickAddVariantId: number | null
  /** Stock of the quick-add variant (0 when sold out): caps the card's quick add like the product page does */
  quickAddStock: number
  createdAt: Date
}

export type VariantView = {
  id: number
  sku: string
  name: L10n
  colorHex: string | null
  imageIndex: number | null
  /** Effective (after promotion) price */
  priceUzs: number
  /** Original price when a promotion applies, else the stored compare-at */
  compareAtUzs: number | null
  stock: number
}

export type ProductDetail = {
  id: number
  slug: string
  brand: string
  badge: string | null
  template: TemplateKind
  status: string
  title: L10n
  subtitle: L10n
  shortSpec: L10n
  descriptionHtml: L10n
  sections: Section[]
  highlights: Highlight[]
  inTheBox: L10n[]
  faq: FaqItem[]
  specs: SpecGroup[]
  images: string[]
  /** YouTube videos shown after the photos in the gallery */
  videos: YouTubeVideo[]
  category: { id: number; slug: string; name: L10n; parent: { slug: string; name: L10n } | null }
  variants: VariantView[]
  specLabels: Record<string, L10n>
  /** Admin-set per-locale SEO title / description (empty = page defaults). */
  seoTitle: L10n
  seoDescription: L10n
}

export function resolveTemplate(p: { templateOverride: string | null }, c: { template: string }): TemplateKind {
  if (p.templateOverride === 'SIMPLE' || p.templateOverride === 'DETAILED') return p.templateOverride
  return c.template === 'SIMPLE' ? 'SIMPLE' : 'DETAILED'
}

const asArray = <T>(v: unknown): T[] => (Array.isArray(v) ? (v as T[]) : [])
const asL10n = (v: unknown): L10n => (v && typeof v === 'object' && !Array.isArray(v) ? (v as L10n) : {})

/** Product row (with its variants) that `toCard` maps to a storefront card. */
export type ProductWithVariants = {
  id: number
  slug: string
  categoryId: number
  brandId: number | null
  title: unknown
  shortSpec: unknown
  badge: string | null
  images: unknown
  createdAt: Date
  variants: { id: number; priceUzs: number; compareAtUzs: number | null; stock: number; sortOrder: number }[]
}

/** Variant price after the best active promotion; compare-at becomes the original price when one applies. */
function effective<V extends { priceUzs: number; compareAtUzs: number | null }>(v: V, p: { id: number; categoryId: number; brandId: number | null }, price: Pricer): V & { discounted: boolean } {
  const r = price({ priceUzs: v.priceUzs, product: p })
  return r.promotionId === null ? { ...v, discounted: false } : { ...v, priceUzs: r.priceUzs, compareAtUzs: r.originalUzs, discounted: true }
}

/** Storefront card of a product (cheapest variant after active promotions, first in-stock variant for quick add). */
/** Photos a product card can flip through. */
const CARD_IMAGES = 6

export function toCard(p: ProductWithVariants, price: Pricer): CardProduct {
  const vs = p.variants.map((v) => effective(v, p, price)).sort((a, b) => a.priceUzs - b.priceUzs || a.sortOrder - b.sortOrder)
  const cheapest = vs[0]
  const firstInStock = vs.find((v) => v.stock > 0)
  const images = asArray<string>(p.images)
  return {
    id: p.id,
    slug: p.slug,
    title: asL10n(p.title),
    shortSpec: asL10n(p.shortSpec),
    badge: p.badge,
    image: images[0] ?? null,
    images: images.slice(0, CARD_IMAGES),
    minPriceUzs: cheapest?.priceUzs ?? 0,
    compareAtUzs: cheapest && cheapest.compareAtUzs != null && cheapest.compareAtUzs > cheapest.priceUzs ? cheapest.compareAtUzs : null,
    hasMultiplePrices: vs.some((v) => v.priceUzs !== cheapest?.priceUzs),
    inStock: Boolean(firstInStock),
    quickAddVariantId: firstInStock ? firstInStock.id : null,
    quickAddStock: firstInStock?.stock ?? 0,
    createdAt: p.createdAt,
  }
}

const cardInclude = { variants: true } as const

async function publishedCards(where: object = {}): Promise<CardProduct[]> {
  const [rows, price] = await Promise.all([
    prisma.product.findMany({
      where: { ...storefrontWhere(), ...where },
      include: cardInclude,
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
    }),
    loadPricer(),
  ])
  return rows.map((r) => toCard(r, price))
}

// ---------- categories ----------

function buildTree(rows: { id: number; slug: string; parentId: number | null; template: string; sortOrder: number; name: unknown }[]): CategoryNode[] {
  const sorted = [...rows].sort((a, b) => a.sortOrder - b.sortOrder || a.id - b.id)
  const nodes = new Map<number, CategoryNode>()
  for (const r of sorted) {
    nodes.set(r.id, {
      id: r.id,
      slug: r.slug,
      name: asL10n(r.name),
      template: r.template === 'SIMPLE' ? 'SIMPLE' : 'DETAILED',
      sortOrder: r.sortOrder,
      children: [],
    })
  }
  const roots: CategoryNode[] = []
  for (const r of sorted) {
    const node = nodes.get(r.id)!
    const parent = r.parentId != null ? nodes.get(r.parentId) : undefined
    if (parent) parent.children.push(node)
    else roots.push(node)
  }
  return roots
}

export async function getNavCategories(): Promise<CategoryNode[]> {
  return buildTree(await prisma.category.findMany())
}

function findNode(nodes: CategoryNode[], slug: string): { node: CategoryNode; parent: CategoryNode | null } | null {
  for (const n of nodes) {
    if (n.slug === slug) return { node: n, parent: null }
    for (const c of n.children) {
      if (c.slug === slug) return { node: c, parent: n }
      const deeper = findNode(c.children, slug)
      if (deeper) return deeper
    }
  }
  return null
}

function collectIds(n: CategoryNode): number[] {
  return [n.id, ...n.children.flatMap(collectIds)]
}

export async function getCategoryPage(
  slug: string,
  opts: { sort?: SortKey } = {},
): Promise<{ category: CategoryNode; parent: CategoryNode | null; products: CardProduct[] } | null> {
  const tree = await getNavCategories()
  const found = findNode(tree, slug)
  if (!found) return null
  const ids = collectIds(found.node)
  const products = await publishedCards({ OR: [{ categoryId: { in: ids } }, { extraCategories: { some: { categoryId: { in: ids } } } }] })
  const sort = opts.sort ?? 'new'
  if (sort === 'price-asc') products.sort((a, b) => a.minPriceUzs - b.minPriceUzs || b.id - a.id)
  else if (sort === 'price-desc') products.sort((a, b) => b.minPriceUzs - a.minPriceUzs || b.id - a.id)
  return { category: found.node, parent: found.parent, products }
}

// ---------- products ----------

/** The storefront renders markup as HTML, so it is sanitized on read too (translation and import also write these). */
function safeRich(v: unknown): L10n {
  const out: L10n = { ...asL10n(v) }
  for (const [l, s] of Object.entries(out) as [keyof L10n, unknown][]) {
    if (typeof s === 'string' && isHtml(s)) out[l] = sanitizeHtml(s)
  }
  return out
}

export async function getProductBySlug(
  slug: string,
  opts: { includeDraft?: boolean } = {},
): Promise<ProductDetail | null> {
  const row = await prisma.product.findUnique({
    where: { slug },
    include: { variants: { orderBy: [{ sortOrder: 'asc' }, { id: 'asc' }] }, category: { include: { parent: true } }, brand: true },
  })
  if (!row) return null
  if (!isSellable(row) && !opts.includeDraft) return null
  const price = await loadPricer()

  const specs = asArray<SpecGroup>(row.specs)
  const keys = new Set<string>()
  for (const g of specs) {
    keys.add(g.group)
    for (const i of asArray<SpecItem>(g.items)) keys.add(i.label)
  }
  const labelRows = keys.size ? await prisma.specLabel.findMany({ where: { key: { in: [...keys] } } }) : []
  const specLabels: Record<string, L10n> = {}
  for (const l of labelRows) specLabels[l.key] = asL10n(l.label)

  return {
    id: row.id,
    slug: row.slug,
    brand: row.brand?.name ?? '',
    badge: row.badge,
    status: row.status,
    template: resolveTemplate(row, row.category),
    title: asL10n(row.title),
    subtitle: asL10n(row.subtitle),
    shortSpec: asL10n(row.shortSpec),
    descriptionHtml: asL10n(row.descriptionHtml),
    sections: asArray<Section>(row.sections).map((s) => ({ ...s, body: safeRich(s.body) })),
    highlights: asArray<Highlight>(row.highlights),
    inTheBox: asArray<L10n>(row.inTheBox),
    faq: asArray<FaqItem>(row.faq).map((f) => ({ ...f, a: safeRich(f.a) })),
    specs,
    images: asArray<string>(row.images),
    videos: asArray<string>(row.videos).flatMap((u) => parseYouTube(u) ?? []),
    category: {
      id: row.category.id,
      slug: row.category.slug,
      name: asL10n(row.category.name),
      parent: row.category.parent ? { slug: row.category.parent.slug, name: asL10n(row.category.parent.name) } : null,
    },
    variants: row.variants.map((raw) => {
      const v = effective(raw, row, price)
      return {
        id: v.id,
        sku: v.sku,
        name: asL10n(v.name),
        colorHex: v.colorHex,
        imageIndex: v.imageIndex,
        priceUzs: v.priceUzs,
        compareAtUzs: v.compareAtUzs,
        stock: v.stock,
      }
    }),
    specLabels,
    seoTitle: asL10n(row.seoTitle),
    seoDescription: asL10n(row.seoDescription),
  }
}

export { searchProducts } from './search/service'

/** Products with a real compare-at discount or an active promotion on any variant. */
export async function getSaleProducts(): Promise<CardProduct[]> {
  const [rows, price] = await Promise.all([
    prisma.product.findMany({ where: storefrontWhere(), include: cardInclude, orderBy: [{ createdAt: 'desc' }, { id: 'desc' }] }),
    loadPricer(),
  ])
  return rows
    .filter((r) => r.variants.some((v) => (v.compareAtUzs != null && v.compareAtUzs > v.priceUzs) || effective(v, r, price).discounted))
    .map((r) => toCard(r, price))
}

export async function getNewArrivals(limit = 8): Promise<CardProduct[]> {
  const [rows, price] = await Promise.all([
    prisma.product.findMany({
      where: storefrontWhere(),
      include: cardInclude,
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      take: limit,
    }),
    loadPricer(),
  ])
  return rows.map((r) => toCard(r, price))
}

export async function getRelated(productId: number, limit = 4): Promise<CardProduct[]> {
  const self = await prisma.product.findUnique({ where: { id: productId }, select: { categoryId: true } })
  if (!self) return []
  const base = { ...storefrontWhere(), id: { not: productId } }
  const same = await prisma.product.findMany({
    where: { ...base, categoryId: self.categoryId },
    include: cardInclude,
    orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
    take: limit,
  })
  let rows = same
  if (rows.length < limit) {
    const others = await prisma.product.findMany({
      where: { ...base, categoryId: { not: self.categoryId } },
      include: cardInclude,
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      take: limit - rows.length,
    })
    rows = [...rows, ...others]
  }
  const price = await loadPricer()
  return rows.map((r) => toCard(r, price))
}
