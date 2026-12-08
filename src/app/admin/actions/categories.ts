'use server'

import { revalidatePath } from 'next/cache'
import { requirePermission, type Staff } from '@/lib/admin/session'
import { logActivity } from '@/lib/admin/activity'
import { deleteCategory, moveCategory, setExtraCategory, setMainCategory, type CategoryAction } from '@/lib/admin/categories'
import { resetSearchCache } from '@/lib/search/service'

// 'catalog' permission, re-checked on every call. Creating/renaming is saveCategoryAction in ../actions.

async function done(r: CategoryAction, staff: Staff, action: string, entity: 'category' | 'product', id: number, summary: string): Promise<CategoryAction> {
  if (r.ok) {
    await logActivity(staff, action, entity, id, summary)
    revalidatePath('/', 'layout')
    resetSearchCache()
  }
  return r
}

export async function deleteCategoryAction(id: number): Promise<CategoryAction> {
  const staff = await requirePermission('catalog')
  return done(await deleteCategory(id), staff, 'delete', 'category', id, `Deleted category #${id}`)
}

export async function moveCategoryAction(id: number, dir: -1 | 1): Promise<CategoryAction> {
  const staff = await requirePermission('catalog')
  return done(await moveCategory(id, dir), staff, 'update', 'category', id, `Moved category #${id} ${dir === -1 ? 'up' : 'down'}`)
}

export async function setExtraCategoryAction(productId: number, categoryId: number, on: boolean): Promise<CategoryAction> {
  const staff = await requirePermission('catalog')
  return done(await setExtraCategory(productId, categoryId, on), staff, 'update', 'product', productId, `${on ? 'Added' : 'Removed'} extra category #${categoryId}`)
}

export async function setMainCategoryAction(productId: number, categoryId: number): Promise<CategoryAction> {
  const staff = await requirePermission('catalog')
  return done(await setMainCategory(productId, categoryId), staff, 'update', 'product', productId, `Set main category #${categoryId}`)
}
