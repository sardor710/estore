'use client'

import { useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import Link from 'next/link'
import { updateVariantQuickAction } from '@/app/admin/actions/products'
import type { ProductRowVariant } from '@/lib/admin/product-list'
import type { VariantPatch } from '@/lib/admin/products'
import AdminDialog from './AdminDialog'
import { btn, btnGhost, input, Label, Notice } from './ui'

export type QuickTarget = { productId: number; title: string; images: string[]; variant: ProductRowVariant }

const ERRORS: Record<string, string> = {
  STALE: 'Price or stock changed while this panel was open (for example an order). Close it and open it again to see the current values.',
  ERP_MANAGED: 'Price and stock of this SKU are managed in ERP.',
}
const digits = (s: string) => (/^\d+$/.test(s.trim()) ? Number(s.trim()) : NaN)

/** One SKU: price, old price, stock, colour and photo, without leaving the list. */
export default function QuickEditDrawer({ target, onClose }: { target: QuickTarget; onClose: () => void }) {
  const { variant: v, images } = target
  const router = useRouter()
  const [price, setPrice] = useState(String(v.priceUzs))
  const [old, setOld] = useState(v.compareAtUzs === null ? '' : String(v.compareAtUzs))
  const [stock, setStock] = useState(String(v.stock))
  const [color, setColor] = useState(v.colorHex ?? '')
  const [imageIndex, setImageIndex] = useState(v.imageIndex)
  const [error, setError] = useState('')
  const [pending, start] = useTransition()

  const patch: VariantPatch = {}
  if (!v.erpManaged && price !== String(v.priceUzs)) patch.priceUzs = digits(price)
  if (!v.erpManaged && stock !== String(v.stock)) patch.stock = digits(stock)
  if (old.trim() !== (v.compareAtUzs === null ? '' : String(v.compareAtUzs))) patch.compareAtUzs = old.trim() === '' ? null : digits(old)
  if (color.trim() !== (v.colorHex ?? '')) patch.colorHex = color.trim() || null
  if (imageIndex !== v.imageIndex) patch.imageIndex = imageIndex
  const dirty = Object.keys(patch).length > 0

  const save = () =>
    start(async () => {
      setError('')
      // NaN does not survive the trip to the server: report it here.
      if (Object.values(patch).some((x) => typeof x === 'number' && Number.isNaN(x))) return setError('Prices and stock must be whole numbers.')
      try {
        const r = await updateVariantQuickAction(v.id, patch, { priceUzs: v.priceUzs, stock: v.stock })
        if (!r.ok) {
          // The list behind must show the new values, or reopening sends the old ones again.
          if (r.error === 'STALE') router.refresh()
          return setError(ERRORS[r.error] ?? r.error)
        }
        router.refresh()
        onClose()
      } catch {
        setError('Could not save. Try again.')
      }
    })

  return (
    <AdminDialog title={`Quick edit ${v.sku}`} onClose={onClose} side>
      <form
        className="space-y-4"
        onSubmit={(e) => {
          e.preventDefault()
          save()
        }}
      >
        <p className="text-sm text-neutral-600">
          {target.title} — <span className="font-medium text-neutral-900">{v.name}</span>
        </p>
        {v.erpManaged ? <Notice kind="info">Price and stock are managed in ERP (erp2.zanko.uz).</Notice> : null}
        <div className="grid grid-cols-2 gap-3">
          <label>
            <Label>Price (UZS)</Label>
            <input className={input} inputMode="numeric" value={price} onChange={(e) => setPrice(e.target.value)} disabled={v.erpManaged} />
          </label>
          <label>
            <Label hint="crossed out">Old price</Label>
            <input className={input} inputMode="numeric" value={old} onChange={(e) => setOld(e.target.value)} />
          </label>
          <label>
            <Label>Stock</Label>
            <input className={input} inputMode="numeric" value={stock} onChange={(e) => setStock(e.target.value)} disabled={v.erpManaged} />
          </label>
          <div>
            <Label hint="#rrggbb">Colour</Label>
            <div className="flex gap-2">
              <input type="color" aria-label="Pick colour" className="h-9 w-10 shrink-0 rounded border border-neutral-300" value={/^#[0-9a-fA-F]{6}$/.test(color) ? color : '#000000'} onChange={(e) => setColor(e.target.value)} />
              <input className={`${input} font-mono`} aria-label="Colour code" value={color} onChange={(e) => setColor(e.target.value)} />
            </div>
          </div>
        </div>
        <fieldset>
          <legend className="mb-1 text-sm font-medium text-neutral-700">Photo of this SKU</legend>
          {images.length ? (
            <div className="grid grid-cols-5 gap-2">
              {images.map((src, i) => (
                <button
                  key={`${i}-${src}`}
                  type="button"
                  aria-pressed={imageIndex === i}
                  aria-label={`Photo ${i + 1}`}
                  onClick={() => setImageIndex(imageIndex === i ? null : i)}
                  className={`aspect-square overflow-hidden rounded-lg border bg-white ${imageIndex === i ? 'border-indigo-600 ring-2 ring-indigo-600' : 'border-neutral-200'}`}
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={src} alt="" loading="lazy" className="h-full w-full object-contain" />
                </button>
              ))}
            </div>
          ) : (
            <p className="text-sm text-neutral-500">The product has no photos yet.</p>
          )}
        </fieldset>
        {error ? <Notice kind="error">{error}</Notice> : null}
        <div className="flex flex-wrap items-center gap-2">
          <button type="submit" className={btn} disabled={!dirty || pending}>
            {pending ? 'Saving…' : 'Save'}
          </button>
          <button type="button" className={btnGhost} onClick={onClose}>
            Cancel
          </button>
          <Link href={`/admin/products/${target.productId}`} className="ml-auto text-sm font-semibold text-indigo-700 underline-offset-2 hover:underline">
            Open full editor
          </Link>
        </div>
      </form>
    </AdminDialog>
  )
}
