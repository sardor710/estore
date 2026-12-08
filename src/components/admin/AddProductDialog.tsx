'use client'

import { useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { Plus } from 'lucide-react'
import { createProductAction } from '@/app/admin/actions/products'
import type { L10n } from '@/lib/localized'
import AdminDialog from './AdminDialog'
import L10nField from './L10nField'
import { btn, btnGhost, input, Label, Notice } from './ui'
import type { Option } from './BulkBar'

export default function AddProductDialog({ categories, brands }: { categories: Option[]; brands: Option[] }) {
  const router = useRouter()
  const [open, setOpen] = useState(false)
  const [title, setTitle] = useState<L10n>({})
  const [brandId, setBrandId] = useState('')
  const [categoryId, setCategoryId] = useState('')
  const [sku, setSku] = useState('')
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [pending, start] = useTransition()
  const err = (k: string) => (errors[k] ? <p role="alert" className="mt-1 text-sm text-red-700">{errors[k]}</p> : null)

  const create = () =>
    start(async () => {
      try {
        const r = await createProductAction({ title, brandId: brandId ? Number(brandId) : null, categoryId: Number(categoryId), sku })
        if (!r.ok) return setErrors(r.errors)
        router.push(`/admin/products/${r.id}`)
      } catch {
        setErrors({ _: 'Could not add the product. Try again.' })
      }
    })

  return (
    <>
      <button type="button" className={btn} onClick={() => setOpen(true)}>
        <Plus size={16} aria-hidden /> Add product
      </button>
      {open ? (
        <AdminDialog title="Add product" onClose={() => setOpen(false)}>
          <form
            className="space-y-4"
            onSubmit={(e) => {
              e.preventDefault()
              create()
            }}
          >
            <div>
              <L10nField label="Product name" value={title} onChange={setTitle} />
              {err('title')}
            </div>
            <label className="block">
              <Label>Brand</Label>
              <select className={input} value={brandId} onChange={(e) => setBrandId(e.target.value)}>
                <option value="">No brand</option>
                {brands.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.label}
                  </option>
                ))}
              </select>
              {err('brandId')}
            </label>
            <label className="block">
              <Label>Main category</Label>
              <select className={input} value={categoryId} onChange={(e) => setCategoryId(e.target.value)}>
                <option value="">Choose…</option>
                {categories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.label}
                  </option>
                ))}
              </select>
              {err('categoryId')}
            </label>
            <label className="block">
              <Label hint="you can add more SKUs next">First SKU</Label>
              <input className={`${input} font-mono`} value={sku} onChange={(e) => setSku(e.target.value)} />
              {err('sku')}
            </label>
            <p className="text-xs text-neutral-500">It is saved as a draft and sent to ERP only when you publish it.</p>
            {errors._ ? <Notice kind="error">{errors._}</Notice> : null}
            <div className="flex justify-end gap-2">
              <button type="button" className={btnGhost} onClick={() => setOpen(false)}>
                Cancel
              </button>
              <button type="submit" className={btn} disabled={pending}>
                {pending ? 'Adding…' : 'Add and open'}
              </button>
            </div>
          </form>
        </AdminDialog>
      ) : null}
    </>
  )
}
