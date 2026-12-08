import { notFound } from 'next/navigation'
import { prisma } from '@/lib/db'
import { loadEditorProduct, productPromotions } from '@/lib/admin/product-view'
import { PageHeader } from '@/components/admin/ui'
import BackLink from '@/components/admin/BackLink'
import ProductEditor from '@/components/admin/ProductEditor'
import { requirePermission } from '@/lib/admin/session'
import { categoryPaths } from '@/lib/admin/category-tree'
import { brandOptions } from '@/lib/admin/brands'

export const metadata = { title: 'Edit product' }

export default async function EditProductPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>
  searchParams: Promise<{ notice?: string }>
}) {
  await requirePermission('catalog')
  const id = Number((await params).id)
  if (!Number.isInteger(id)) notFound()
  const [product, cats, brands, promotions, sp] = await Promise.all([
    loadEditorProduct(id),
    prisma.category.findMany({ orderBy: [{ sortOrder: 'asc' }, { id: 'asc' }] }),
    brandOptions(),
    productPromotions(id),
    searchParams,
  ])
  if (!product) notFound()
  const categories = categoryPaths(cats).map((c) => ({ id: c.id, label: c.label, template: c.template }))
  const title = product.input.title.en || product.input.title.uz || product.input.slug

  return (
    <>
      <BackLink href="/admin/products">Products</BackLink>
      <PageHeader title={title} />
      <ProductEditor key={product.id} product={product} categories={categories} brands={brands} promotions={promotions} initialNotice={sp.notice} />
    </>
  )
}
