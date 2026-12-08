'use client'

import { useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { Pencil, Trash2 } from 'lucide-react'
import { deleteVariantAction } from '@/app/admin/actions/products'
import type { ProductRowVariant } from '@/lib/admin/product-list'

const b = 'rounded-lg p-1.5 text-neutral-600 hover:bg-neutral-100 hover:text-neutral-900 disabled:opacity-30'

/** Quick edit and delete of one SKU. */
export default function SkuActions({ variant, onEdit, onError }: { variant: ProductRowVariant; onEdit: () => void; onError: (text: string) => void }) {
  const router = useRouter()
  const [pending, start] = useTransition()
  const remove = () => {
    if (!window.confirm(`Delete SKU ${variant.sku} permanently? This cannot be undone.`)) return
    onError('')
    start(async () => {
      const r = await deleteVariantAction(variant.id)
      if (!r.ok) return onError(r.error)
      router.refresh()
    })
  }
  return (
    <span className="flex shrink-0 justify-end">
      <button type="button" className={b} onClick={onEdit} aria-label={`Quick edit ${variant.sku}`} title="Quick edit">
        <Pencil size={15} />
      </button>
      <button type="button" className={`${b} hover:!bg-red-50 hover:text-red-700`} onClick={remove} disabled={pending} aria-label={`Delete ${variant.sku}`} title="Delete SKU">
        <Trash2 size={15} />
      </button>
    </span>
  )
}
