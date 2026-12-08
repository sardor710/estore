import { prisma } from '@/lib/db'
import { PageHeader } from '@/components/admin/ui'
import CategoryManager, { type CategoryProduct } from '@/components/admin/categories/CategoryManager'
import { categoryName, type CategoryItem } from '@/lib/admin/category-tree'
import type { L10n } from '@/lib/localized'
import { requirePermission } from '@/lib/admin/session'

export const metadata = { title: 'Categories' }

export default async function CategoriesPage() {
  await requirePermission('catalog')
  const [cats, products] = await Promise.all([
    prisma.category.findMany({ orderBy: [{ sortOrder: 'asc' }, { id: 'asc' }] }),
    prisma.product.findMany({ select: { id: true, slug: true, title: true, images: true, status: true, categoryId: true, extraCategories: { select: { categoryId: true } } }, orderBy: { id: 'desc' } }),
  ])
  const categories: CategoryItem[] = cats.map((c) => ({
    id: c.id,
    slug: c.slug,
    name: (c.name && typeof c.name === 'object' && !Array.isArray(c.name) ? c.name : {}) as L10n,
    parentId: c.parentId,
    sortOrder: c.sortOrder,
    template: c.template === 'SIMPLE' ? 'SIMPLE' : 'DETAILED',
  }))
  const rows: CategoryProduct[] = products.map((p) => ({
    id: p.id,
    title: categoryName({ name: p.title, slug: p.slug }),
    image: Array.isArray(p.images) && typeof p.images[0] === 'string' ? p.images[0] : null,
    published: p.status === 'PUBLISHED',
    categoryId: p.categoryId,
    extraIds: p.extraCategories.map((x) => x.categoryId),
  }))
  return (
    <>
      <PageHeader title="Categories" description="Categories and subcategories, in the order the store shows them. Select one to edit it and manage its products." />
      <CategoryManager categories={categories} products={rows} />
    </>
  )
}
