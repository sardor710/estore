import type { L10n } from '@/lib/localized'

// Client-safe view of the two-level category tree used by the admin screens.

export type CategoryItem = { id: number; slug: string; name: L10n; parentId: number | null; sortOrder: number; template: 'SIMPLE' | 'DETAILED' }

export const categoryName = (c: { name: unknown; slug: string }) => {
  const n = (c.name ?? {}) as L10n
  return n.en || n.uz || n.ru || c.slug
}

/** Tree order (each category followed by its subcategories), with "Parent › Sub" labels. */
export function categoryPaths<C extends { id: number; slug: string; name: unknown; parentId: number | null; sortOrder: number }>(rows: C[]): (C & { label: string; depth: 0 | 1 })[] {
  const sorted = [...rows].sort((a, b) => a.sortOrder - b.sortOrder || a.id - b.id)
  const ids = new Set(rows.map((r) => r.id))
  return sorted
    .filter((c) => c.parentId === null || !ids.has(c.parentId))
    .flatMap((top) => [
      { ...top, label: categoryName(top), depth: 0 as const },
      ...sorted.filter((c) => c.parentId === top.id).map((c) => ({ ...c, label: `${categoryName(top)} › ${categoryName(c)}`, depth: 1 as const })),
    ])
}
