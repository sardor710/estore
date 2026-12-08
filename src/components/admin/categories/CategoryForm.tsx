'use client'

import { useState, useTransition } from 'react'
import { saveCategoryAction } from '@/app/admin/actions'
import { deleteCategoryAction } from '@/app/admin/actions/categories'
import { categoryName, categoryPaths, type CategoryItem } from '@/lib/admin/category-tree'
import type { L10n } from '@/lib/localized'
import L10nField from '../L10nField'
import { btn, btnDanger, card, input, Label, Notice } from '../ui'

const slugOf = (name: L10n) =>
  (name.en || name.uz || '')
    .toLowerCase()
    .replace(/[ʻʼ'’`]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60)

export default function CategoryForm({
  category,
  parentId,
  categories,
  productCount,
  onSaved,
  onDeleted,
}: {
  category: CategoryItem | null
  parentId: number | null
  categories: CategoryItem[]
  productCount: number
  onSaved: (id: number) => void
  onDeleted: () => void
}) {
  const [name, setName] = useState<L10n>(category?.name ?? {})
  const [slug, setSlug] = useState(category?.slug ?? '')
  const [parent, setParent] = useState<number | null>(parentId)
  const [template, setTemplate] = useState<CategoryItem['template']>(category?.template ?? 'DETAILED')
  const [slugTouched, setSlugTouched] = useState(Boolean(category))
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [ok, setOk] = useState(false)
  const [pending, start] = useTransition()

  const tops = categoryPaths(categories).filter((c) => c.depth === 0 && c.id !== category?.id)
  const subCount = category ? categories.filter((c) => c.parentId === category.id).length : 0
  const blocked = subCount ? 'Move or delete its subcategories first.' : productCount ? 'Move or remove its products first.' : ''
  const parentName = parent === null ? null : categories.find((c) => c.id === parent)

  const save = () =>
    start(async () => {
      setOk(false)
      // A new or re-parented category goes to the end of its new siblings.
      const last = Math.max(-1, ...categories.filter((c) => c.parentId === parent && c.id !== category?.id).map((c) => c.sortOrder))
      const sortOrder = category && category.parentId === parent ? category.sortOrder : last + 1
      const r = await saveCategoryAction(category?.id ?? null, { slug, name, parentId: parent, sortOrder, template })
      if (!r.ok) return setErrors(r.errors)
      setErrors({})
      setOk(true)
      onSaved(r.id)
    })

  const remove = () => {
    if (!category || !window.confirm(`Delete the category “${categoryName(category)}”?`)) return
    start(async () => {
      const r = await deleteCategoryAction(category.id)
      if (!r.ok) return setErrors({ _: r.error })
      onDeleted()
    })
  }
  const err = (k: string) => (errors[k] ? <p role="alert" className="mt-1 text-sm text-red-700">{errors[k]}</p> : null)
  const title = category ? `Edit “${categoryName(category)}”` : parentName ? `New subcategory in ${categoryName(parentName)}` : 'New category'

  return (
    <section className={`${card} space-y-4`} aria-label={title}>
      <h2 className="text-base font-semibold text-neutral-900">{title}</h2>
      <div>
        <L10nField
          label="Name"
          value={name}
          onChange={(next) => {
            setName(next)
            if (!slugTouched) setSlug(slugOf(next))
            setOk(false)
          }}
        />
        {err('name')}
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <label>
          <Label>Inside</Label>
          <select className={input} value={parent ?? ''} disabled={subCount > 0} onChange={(e) => setParent(e.target.value ? Number(e.target.value) : null)}>
            <option value="">Top level (main menu)</option>
            {tops.map((c) => (
              <option key={c.id} value={c.id}>
                Subcategory of {c.label}
              </option>
            ))}
          </select>
          {subCount > 0 ? <p className="mt-1 text-xs text-neutral-500">It has subcategories, so it stays at the top level.</p> : null}
          {err('parentId')}
        </label>
        <label>
          <Label hint="web address, filled from the name">Slug</Label>
          <input
            className={`${input} font-mono text-xs`}
            value={slug}
            onChange={(e) => {
              setSlug(e.target.value)
              setSlugTouched(true)
            }}
          />
          {err('slug')}
        </label>
        <label className="sm:col-span-2">
          <Label>Product page layout</Label>
          <select className={input} value={template} onChange={(e) => setTemplate(e.target.value as CategoryItem['template'])}>
            <option value="DETAILED">Detailed — big overview sections, specs and FAQ</option>
            <option value="SIMPLE">Simple — compact page without overview sections or FAQ</option>
          </select>
          <p className="mt-1 text-xs text-neutral-500">Used by products whose main category this is (a product can override it).</p>
          {err('template')}
        </label>
      </div>
      {errors._ ? <Notice kind="error">{errors._}</Notice> : null}
      <div className="flex flex-wrap items-center gap-3">
        <button type="button" className={btn} onClick={save} disabled={pending}>
          {category ? 'Save changes' : 'Create category'}
        </button>
        {ok ? <span role="status" className="text-sm text-green-700">Saved</span> : null}
        {category ? (
          <span className="ml-auto flex flex-wrap items-center gap-2">
            {blocked ? <span className="text-xs text-neutral-500">{blocked}</span> : null}
            <button type="button" className={btnDanger} onClick={remove} disabled={pending || Boolean(blocked)}>
              Delete
            </button>
          </span>
        ) : null}
      </div>
    </section>
  )
}
