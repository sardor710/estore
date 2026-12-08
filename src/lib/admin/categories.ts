import { prisma } from '@/lib/db'
import { cleanL10n, SLUG_RE } from '@/lib/admin/products-shared'
import type { L10n } from '@/lib/localized'

export type CategoryInput = {
  slug: string
  name: L10n
  parentId: number | null
  sortOrder: number
  template: 'SIMPLE' | 'DETAILED'
}

export type CategoryResult = { ok: true; id: number } | { ok: false; errors: Record<string, string> }

async function validate(input: CategoryInput, selfId: number | null): Promise<Record<string, string>> {
  const errors: Record<string, string> = {}
  const slug = (input.slug ?? '').trim()
  if (!SLUG_RE.test(slug)) errors.slug = 'Slug may contain only a-z, 0-9 and single dashes.'
  else {
    const clash = await prisma.category.findUnique({ where: { slug }, select: { id: true } })
    if (clash && clash.id !== selfId) errors.slug = 'This slug is already used by another category.'
  }
  if (!Object.keys(cleanL10n(input.name)).length) errors.name = 'Give the category a name in at least one language.'
  if (input.template !== 'SIMPLE' && input.template !== 'DETAILED') errors.template = 'Template must be SIMPLE or DETAILED.'
  if (!Number.isInteger(input.sortOrder)) errors.sortOrder = 'Order must be a whole number.'
  if (input.parentId !== null) {
    if (!Number.isInteger(input.parentId) || !(await prisma.category.findUnique({ where: { id: input.parentId }, select: { id: true } }))) {
      errors.parentId = 'Parent category does not exist.'
    } else if (input.parentId === selfId) {
      errors.parentId = 'A category cannot be its own ancestor.'
    } else {
      // Two levels only (category › subcategory): the store menus show no more.
      const parent = await prisma.category.findUniqueOrThrow({ where: { id: input.parentId }, select: { parentId: true } })
      if (parent.parentId !== null) errors.parentId = 'Subcategories cannot have their own subcategories.'
      else if (selfId !== null && (await prisma.category.count({ where: { parentId: selfId } }))) errors.parentId = 'This category has subcategories, so it must stay at the top level.'
    }
  }
  return errors
}

function data(input: CategoryInput) {
  return {
    slug: input.slug.trim(),
    name: cleanL10n(input.name),
    parentId: input.parentId,
    sortOrder: input.sortOrder,
    template: input.template,
  }
}

export async function createCategory(input: CategoryInput): Promise<CategoryResult> {
  const errors = await validate(input, null)
  if (Object.keys(errors).length) return { ok: false, errors }
  const c = await prisma.category.create({ data: data(input) })
  return { ok: true, id: c.id }
}

export async function updateCategory(id: number, input: CategoryInput): Promise<CategoryResult> {
  if (!(await prisma.category.findUnique({ where: { id }, select: { id: true } }))) return { ok: false, errors: { _: 'Category not found.' } }
  const errors = await validate(input, id)
  if (Object.keys(errors).length) return { ok: false, errors }
  await prisma.category.update({ where: { id }, data: data(input) })
  return { ok: true, id }
}

export type CategoryAction = { ok: true } | { ok: false; error: string }

/** Only an empty category can go; promotions that targeted it lose the target. */
export async function deleteCategory(id: number): Promise<CategoryAction> {
  return prisma.$transaction(async (tx) => {
    if (!(await tx.category.findUnique({ where: { id }, select: { id: true } }))) return { ok: false as const, error: 'Category not found.' }
    const subs = await tx.category.count({ where: { parentId: id } })
    if (subs) return { ok: false as const, error: `It has ${subs} subcategor${subs === 1 ? 'y' : 'ies'}. Move or delete them first.` }
    const used = await tx.product.count({ where: { OR: [{ categoryId: id }, { extraCategories: { some: { categoryId: id } } }] } })
    if (used) return { ok: false as const, error: `It still has ${used} product${used === 1 ? '' : 's'}. Move or remove them first.` }
    await tx.category.delete({ where: { id } })
    for (const promo of await tx.promotion.findMany({ where: { targetType: 'CATEGORY' } })) {
      const ids = Array.isArray(promo.targetIds) ? promo.targetIds : []
      if (!ids.includes(id)) continue
      const rest = ids.filter((x) => x !== id)
      await tx.promotion.update({ where: { id: promo.id }, data: { targetIds: rest, ...(rest.length === 0 ? { enabled: false } : {}) } })
    }
    return { ok: true as const }
  })
}

/** One step up or down among the categories sharing its parent (renumbers them 0..n). */
export async function moveCategory(id: number, dir: -1 | 1): Promise<CategoryAction> {
  const self = await prisma.category.findUnique({ where: { id }, select: { parentId: true } })
  if (!self) return { ok: false, error: 'Category not found.' }
  const ids = (await prisma.category.findMany({ where: { parentId: self.parentId }, orderBy: [{ sortOrder: 'asc' }, { id: 'asc' }], select: { id: true } })).map((c) => c.id)
  const i = ids.indexOf(id)
  const j = i + (dir === -1 ? -1 : 1)
  if (j < 0 || j >= ids.length) return { ok: true }
  ;[ids[i], ids[j]] = [ids[j], ids[i]]
  await prisma.$transaction(ids.map((c, n) => prisma.category.update({ where: { id: c }, data: { sortOrder: n } })))
  return { ok: true }
}

async function both(productId: number, categoryId: number) {
  const [product, category] = await Promise.all([
    prisma.product.findUnique({ where: { id: productId }, select: { categoryId: true } }),
    prisma.category.findUnique({ where: { id: categoryId }, select: { id: true } }),
  ])
  return product && category ? product : null
}
const MISSING = { ok: false as const, error: 'That product or category no longer exists. Reload the page.' }

/** `updatedAt` moves so a product editor opened earlier cannot silently undo the change. */
export async function setExtraCategory(productId: number, categoryId: number, on: boolean): Promise<CategoryAction> {
  const product = await both(productId, categoryId)
  if (!product) return MISSING
  const key = { productId, categoryId }
  await prisma.$transaction([
    prisma.productCategory.deleteMany({ where: key }),
    ...(on && product.categoryId !== categoryId ? [prisma.productCategory.create({ data: key })] : []),
    prisma.product.update({ where: { id: productId }, data: { updatedAt: new Date() } }),
  ])
  return { ok: true }
}

export async function setMainCategory(productId: number, categoryId: number): Promise<CategoryAction> {
  if (!(await both(productId, categoryId))) return MISSING
  await prisma.$transaction([
    prisma.productCategory.deleteMany({ where: { productId, categoryId } }),
    prisma.product.update({ where: { id: productId }, data: { categoryId, updatedAt: new Date() } }),
  ])
  return { ok: true }
}
