import Link from 'next/link'
import { ExternalLink, Plus } from 'lucide-react'
import { requirePermission } from '@/lib/admin/session'
import { listBanners } from '@/lib/admin/banners'
import { prisma } from '@/lib/db'
import { getHomepageConfig } from '@/lib/homepage'
import { getSaleProducts } from '@/lib/catalog'
import type { L10n } from '@/lib/localized'
import { btn, btnGhost, PageHeader } from '@/components/admin/ui'
import BannerList from '@/components/admin/BannerList'
import HomepageEditor, { type CategoryOption } from '@/components/admin/HomepageEditor'
import type { PickOption } from '@/components/admin/ProductPicker'

export const metadata = { title: 'Homepage' }

const en = (v: unknown, fallback: string) => {
  const t = (v ?? {}) as L10n
  return t.en || t.uz || t.ru || fallback
}

export default async function HomepageAdminPage() {
  await requirePermission('banners')
  const [config, banners, cats, products, sale] = await Promise.all([
    getHomepageConfig(),
    listBanners(),
    prisma.category.findMany({ orderBy: [{ sortOrder: 'asc' }, { id: 'asc' }] }),
    prisma.product.findMany({ select: { id: true, slug: true, title: true, images: true, status: true }, orderBy: { updatedAt: 'desc' } }),
    getSaleProducts(),
  ])
  const categories: CategoryOption[] = cats
    .filter((c) => c.parentId === null)
    .flatMap((top) => [
      { id: top.id, label: en(top.name, top.slug), top: true },
      ...cats.filter((c) => c.parentId === top.id).map((c) => ({ id: c.id, label: `${en(top.name, top.slug)} › ${en(c.name, c.slug)}`, top: false })),
    ])
  const onSale = new Set(sale.map((p) => p.id))
  const published = new Set(config.topIds.concat(config.pinnedDiscountIds))
  const options: PickOption[] = products
    .filter((p) => p.status === 'PUBLISHED' || published.has(p.id))
    .map((p) => ({
      id: p.id,
      label: en(p.title, p.slug),
      image: Array.isArray(p.images) && typeof p.images[0] === 'string' ? p.images[0] : null,
      note: p.status !== 'PUBLISHED' ? 'Not published: hidden' : onSale.has(p.id) ? 'On sale' : undefined,
    }))

  return (
    <>
      <PageHeader
        title="Homepage"
        description="What customers see on the front page, from top to bottom."
        actions={
          <a href="/" target="_blank" rel="noreferrer" className={btnGhost}>
            <ExternalLink size={16} aria-hidden /> View store
          </a>
        }
      />
      <HomepageEditor
        initial={config}
        categories={categories}
        products={options}
        banners={
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-sm text-neutral-600">Banner changes are saved immediately.</p>
              <Link href="/admin/banners/new" className={btn}>
                <Plus size={16} aria-hidden /> Add banner
              </Link>
            </div>
            <BannerList banners={banners} />
          </div>
        }
      />
    </>
  )
}
