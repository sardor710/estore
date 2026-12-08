'use client'

import { useState } from 'react'
import { MAX_PICKS } from '@/lib/homepage-shared'
import ListControls, { move } from './ListControls'
import { input } from './ui'

export type PickOption = { id: number; label: string; note?: string; image: string | null }

/** An ordered, hand-picked product list: search to add, arrows to reorder. */
export default function ProductPicker({ options, value, onChange, label }: { options: PickOption[]; value: number[]; onChange: (ids: number[]) => void; label: string }) {
  const [q, setQ] = useState('')
  const byId = new Map(options.map((o) => [o.id, o]))
  const needle = q.trim().toLowerCase()
  const found = needle ? options.filter((o) => !value.includes(o.id) && o.label.toLowerCase().includes(needle)).slice(0, 8) : []
  const full = value.length >= MAX_PICKS
  const thumb = (src: string | null) =>
    src ? (
      // eslint-disable-next-line @next/next/no-img-element
      <img src={src} alt="" className="size-9 shrink-0 rounded-md border border-neutral-200 bg-white object-contain" />
    ) : (
      <span className="size-9 shrink-0 rounded-md border border-dashed border-neutral-300" />
    )

  return (
    <div className="space-y-2">
      {value.length ? (
        <ol className="space-y-1.5" aria-label={label}>
          {value.map((id, i) => {
            const o = byId.get(id)
            return (
              <li key={id} className="flex items-center gap-3 rounded-lg border border-neutral-200 bg-white p-2">
                <span className="w-5 text-right text-xs tabular-nums text-neutral-500">{i + 1}</span>
                {thumb(o?.image ?? null)}
                <span className="min-w-0 flex-1 text-sm text-neutral-900">
                  {o?.label ?? `Product #${id}`}
                  {o?.note ? <span className="ml-2 text-xs font-semibold text-amber-700">{o.note}</span> : null}
                </span>
                <ListControls index={i} length={value.length} what={o?.label ?? `product ${id}`} onMove={(d) => onChange(move(value, i, d))} onRemove={() => onChange(value.filter((x) => x !== id))} />
              </li>
            )
          })}
        </ol>
      ) : (
        <p className="text-sm text-neutral-500">Nothing picked yet.</p>
      )}
      <input className={input} value={q} onChange={(e) => setQ(e.target.value)} placeholder={full ? `Maximum ${MAX_PICKS} products` : 'Search a product to add…'} aria-label={`Add to ${label}`} disabled={full} />
      {found.length ? (
        <ul className="divide-y divide-neutral-100 rounded-lg border border-neutral-200 bg-white">
          {found.map((o) => (
            <li key={o.id}>
              <button
                type="button"
                className="flex w-full items-center gap-3 p-2 text-left text-sm hover:bg-neutral-50"
                onClick={() => {
                  onChange([...value, o.id])
                  setQ('')
                }}
              >
                {thumb(o.image)}
                <span className="flex-1">{o.label}</span>
                <span className="text-xs font-semibold text-indigo-700">Add</span>
              </button>
            </li>
          ))}
        </ul>
      ) : needle ? (
        <p className="text-sm text-neutral-500">No published product matches.</p>
      ) : null}
    </div>
  )
}
