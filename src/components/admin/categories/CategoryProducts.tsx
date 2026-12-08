'use client'

import { useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import Link from 'next/link'
import { setExtraCategoryAction, setMainCategoryAction } from '@/app/admin/actions/categories'
import { categoryName, categoryPaths, type CategoryItem } from '@/lib/admin/category-tree'
import { Badge, btnGhost, btnSm, card, input, Notice } from '../ui'
import type { CategoryProduct } from './CategoryManager'

/** The products listed in one category: attach (as extra or main), detach, or move elsewhere. */
export default function CategoryProducts({ category, categories, products }: { category: CategoryItem; categories: CategoryItem[]; products: CategoryProduct[] }) {
  const router = useRouter()
  const [q, setQ] = useState('')
  const [error, setError] = useState('')
  const [pending, start] = useTransition()
  const paths = categoryPaths(categories)
  const labelOf = new Map(paths.map((c) => [c.id, c.label]))
  const main = products.filter((p) => p.categoryId === category.id)
  const extra = products.filter((p) => p.extraIds.includes(category.id))
  const needle = q.trim().toLowerCase()
  const found = needle ? products.filter((p) => p.categoryId !== category.id && !p.extraIds.includes(category.id) && p.title.toLowerCase().includes(needle)).slice(0, 8) : []

  const run = (fn: () => Promise<{ ok: true } | { ok: false; error: string }>) => {
    setError('')
    start(async () => {
      const r = await fn()
      if (!r.ok) setError(r.error)
      router.refresh()
    })
  }

  const name = (p: CategoryProduct) => (
    <span className="flex min-w-0 flex-1 items-center gap-3">
      {p.image ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={p.image} alt="" loading="lazy" className="size-9 shrink-0 rounded-md border border-neutral-200 bg-white object-contain" />
      ) : (
        <span className="size-9 shrink-0 rounded-md border border-dashed border-neutral-300" />
      )}
      <span className="min-w-0">
        <Link href={`/admin/products/${p.id}`} className="text-sm font-medium text-neutral-900 underline-offset-2 hover:underline">
          {p.title}
        </Link>
        {p.published ? null : <span className="ml-2 text-xs text-amber-700">Draft</span>}
        {p.categoryId !== category.id ? <span className="block text-xs text-neutral-500">Main category: {labelOf.get(p.categoryId)}</span> : null}
      </span>
    </span>
  )

  return (
    <section className={`${card} space-y-3`} aria-label="Products in this category">
      <h2 className="text-base font-semibold text-neutral-900">Products in “{categoryName(category)}”</h2>
      {error ? <Notice kind="error">{error}</Notice> : null}
      {categories.some((c) => c.parentId === category.id) ? (
        <p className="text-xs text-neutral-500">The number in the tree also counts products in its subcategories; select a subcategory to see those.</p>
      ) : null}

      <div>
        <input className={input} value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search a product to add here…" aria-label="Add a product to this category" />
        {found.length ? (
          <ul className="mt-2 divide-y divide-neutral-100 rounded-lg border border-neutral-200">
            {found.map((p) => (
              <li key={p.id} className="flex flex-wrap items-center gap-2 p-2">
                {name(p)}
                <button type="button" className={`${btnGhost} ${btnSm}`} disabled={pending} onClick={() => run(() => setExtraCategoryAction(p.id, category.id, true))}>
                  Add as extra
                </button>
                <button type="button" className={`${btnGhost} ${btnSm}`} disabled={pending} onClick={() => run(() => setMainCategoryAction(p.id, category.id))}>
                  Make main
                </button>
              </li>
            ))}
          </ul>
        ) : needle ? (
          <p className="mt-2 text-sm text-neutral-500">No other product matches.</p>
        ) : null}
      </div>

      {main.length + extra.length === 0 ? <p className="text-sm text-neutral-500">No products yet.</p> : null}
      <ul className="divide-y divide-neutral-100">
        {main.map((p) => (
          <li key={p.id} className="flex flex-wrap items-center gap-2 py-2">
            {name(p)}
            <Badge tone="blue">Main</Badge>
            <select
              className="rounded-lg border border-neutral-300 bg-white px-2 py-1 text-xs"
              value=""
              disabled={pending}
              aria-label={`Move ${p.title} to another category`}
              onChange={(e) => e.target.value && run(() => setMainCategoryAction(p.id, Number(e.target.value)))}
            >
              <option value="">Move to…</option>
              {paths
                .filter((c) => c.id !== category.id)
                .map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.label}
                  </option>
                ))}
            </select>
          </li>
        ))}
        {extra.map((p) => (
          <li key={p.id} className="flex flex-wrap items-center gap-2 py-2">
            {name(p)}
            <Badge>Extra</Badge>
            <button type="button" className={`${btnGhost} ${btnSm}`} disabled={pending} onClick={() => run(() => setExtraCategoryAction(p.id, category.id, false))}>
              Remove
            </button>
          </li>
        ))}
      </ul>
    </section>
  )
}
