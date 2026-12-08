'use client'

import { useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { ArrowDown, ArrowUp, Plus } from 'lucide-react'
import { moveCategoryAction } from '@/app/admin/actions/categories'
import { categoryPaths, type CategoryItem } from '@/lib/admin/category-tree'
import { btn, card, Notice } from '../ui'
import CategoryForm from './CategoryForm'
import CategoryProducts from './CategoryProducts'

export type CategoryProduct = { id: number; title: string; image: string | null; published: boolean; categoryId: number; extraIds: number[] }

/** Which form is open: an existing category, or a new one under `parentId`. */
type Selected = { id: number } | { new: true; parentId: number | null }

const arrow = 'rounded-md p-1 text-neutral-500 hover:bg-neutral-100 hover:text-neutral-900 disabled:opacity-25 disabled:hover:bg-transparent'

export default function CategoryManager({ categories, products }: { categories: CategoryItem[]; products: CategoryProduct[] }) {
  const router = useRouter()
  const tree = categoryPaths(categories)
  const [selected, setSelected] = useState<Selected>(tree.length ? { id: tree[0].id } : { new: true, parentId: null })
  const [error, setError] = useState('')
  const [pending, start] = useTransition()
  const current = 'id' in selected ? categories.find((c) => c.id === selected.id) : undefined

  /** Products listed in a category or any of its subcategories (main or extra), counted once. */
  const countOf = (id: number) => {
    const ids = new Set([id, ...categories.filter((c) => c.parentId === id).map((c) => c.id)])
    return products.filter((p) => ids.has(p.categoryId) || p.extraIds.some((x) => ids.has(x))).length
  }
  const siblings = (parentId: number | null) => tree.filter((c) => c.parentId === parentId)

  const move = (id: number, dir: -1 | 1) => {
    setError('')
    start(async () => {
      const r = await moveCategoryAction(id, dir)
      if (!r.ok) setError(r.error)
      router.refresh()
    })
  }

  return (
    <div className="grid items-start gap-4 lg:grid-cols-[22rem_minmax(0,1fr)]">
      <nav className={`${card} space-y-3`} aria-label="Category tree">
        <button type="button" className={`${btn} w-full`} onClick={() => setSelected({ new: true, parentId: null })}>
          <Plus size={16} aria-hidden /> Add category
        </button>
        {error ? <Notice kind="error">{error}</Notice> : null}
        <ul className="space-y-0.5">
          {tree.map((c) => {
            const peers = siblings(c.parentId)
            const at = peers.findIndex((x) => x.id === c.id)
            const active = 'id' in selected && selected.id === c.id
            const name = c.depth ? c.label.split(' › ')[1] : c.label
            return (
              <li key={c.id} className={c.depth ? 'ml-5 border-l border-neutral-200 pl-2' : 'pt-1'}>
                <div className={`flex items-center gap-1 rounded-lg px-1.5 py-1 ${active ? 'bg-indigo-50 ring-1 ring-indigo-200' : 'hover:bg-neutral-50'}`}>
                  <button type="button" className={`min-w-0 flex-1 text-left text-sm ${c.depth ? '' : 'font-semibold'} ${active ? 'text-indigo-800' : 'text-neutral-900'}`} aria-current={active || undefined} onClick={() => setSelected({ id: c.id })}>
                    {name} <span className="text-xs font-normal text-neutral-500">({countOf(c.id)})</span>
                  </button>
                  <button type="button" className={arrow} disabled={pending || at === 0} onClick={() => move(c.id, -1)} aria-label={`Move ${name} up`}>
                    <ArrowUp size={14} />
                  </button>
                  <button type="button" className={arrow} disabled={pending || at === peers.length - 1} onClick={() => move(c.id, 1)} aria-label={`Move ${name} down`}>
                    <ArrowDown size={14} />
                  </button>
                  {c.depth === 0 ? (
                    <button type="button" className={`${arrow} text-indigo-700`} onClick={() => setSelected({ new: true, parentId: c.id })} aria-label={`Add subcategory to ${name}`} title="Add subcategory">
                      <Plus size={14} />
                    </button>
                  ) : (
                    <span className="w-[22px]" />
                  )}
                </div>
              </li>
            )
          })}
        </ul>
        {tree.length === 0 ? <p className="text-sm text-neutral-500">No categories yet.</p> : null}
      </nav>

      <div className="space-y-4">
        <CategoryForm
          // `current` arrives one refresh after creating: remount then, so the form fills from it.
          key={'id' in selected ? `c${selected.id}-${current ? 'ready' : 'loading'}` : `n${selected.parentId}`}
          category={current ?? null}
          parentId={current ? current.parentId : 'new' in selected ? selected.parentId : null}
          categories={categories}
          productCount={current ? countOf(current.id) : 0}
          onSaved={(id) => {
            setSelected({ id })
            router.refresh()
          }}
          onDeleted={() => {
            setSelected(tree.length > 1 ? { id: tree.find((c) => c.id !== current?.id)!.id } : { new: true, parentId: null })
            router.refresh()
          }}
        />
        {current ? <CategoryProducts key={current.id} category={current} categories={categories} products={products} /> : null}
      </div>
    </div>
  )
}
