'use client'

import { useState, useTransition, type ReactNode } from 'react'
import { useRouter } from 'next/navigation'
import { ArrowDown, ArrowUp } from 'lucide-react'
import { saveHomepageAction } from '@/app/admin/actions/homepage'
import { DEFAULT_HOMEPAGE, HEADING_MAX, type HomepageConfig, type SectionId } from '@/lib/homepage-shared'
import L10nField from './L10nField'
import ListControls, { move } from './ListControls'
import ProductPicker, { type PickOption } from './ProductPicker'
import { btn, card, Notice } from './ui'

export type CategoryOption = { id: number; label: string; top: boolean }

const NAMES: Record<SectionId, { title: string; text: string; builtIn: string }> = {
  banners: { title: 'Banners', text: 'The large slides.', builtIn: '' },
  categories: { title: 'Categories', text: 'Category tiles.', builtIn: 'Shop by category' },
  top: { title: 'Top products', text: 'A carousel of products you pick. Hidden while empty.', builtIn: 'Top products' },
  arrivals: { title: 'New arrivals', text: 'The 8 newest products, filled automatically.', builtIn: 'New arrivals' },
  discounts: { title: 'Discounts', text: 'A carousel of everything on sale. Hidden while nothing is.', builtIn: 'On sale' },
}

const arrow = 'rounded-lg p-1.5 text-neutral-600 hover:bg-neutral-100 disabled:opacity-30 disabled:hover:bg-transparent'

export default function HomepageEditor({ initial, categories, products, banners }: { initial: HomepageConfig; categories: CategoryOption[]; products: PickOption[]; banners: ReactNode }) {
  const router = useRouter()
  const [config, setConfig] = useState(initial)
  const [dirty, setDirty] = useState(false)
  const [msg, setMsg] = useState<{ kind: 'ok' | 'error'; text: string } | null>(null)
  const [pending, start] = useTransition()
  const patch = (p: Partial<HomepageConfig>) => {
    setConfig((c) => ({ ...c, ...p }))
    setDirty(true)
    setMsg(null)
  }
  const topCategories = categories.filter((c) => c.top).map((c) => c.id)
  const chosen = config.categoryIds
  const labelOf = new Map(categories.map((c) => [c.id, c.label]))

  function save() {
    start(async () => {
      try {
        await saveHomepageAction(config)
        setDirty(false)
        setMsg({ kind: 'ok', text: 'Saved. The homepage is updated.' })
        router.refresh()
      } catch {
        setMsg({ kind: 'error', text: 'Could not save. Reload the page and try again.' })
      }
    })
  }

  const categoryControls = (
    <div className="space-y-3">
      <label className="flex items-center gap-2 text-sm">
        <input type="radio" checked={chosen === null} onChange={() => patch({ categoryIds: null })} /> All top-level categories (new ones appear automatically)
      </label>
      <label className="flex items-center gap-2 text-sm">
        <input type="radio" checked={chosen !== null} onChange={() => patch({ categoryIds: topCategories })} /> Only the categories I choose, in my order
      </label>
      {chosen !== null ? (
        <div className="space-y-2">
          <ol className="space-y-1.5" aria-label="Shown categories">
            {chosen.map((id, i) => (
              <li key={id} className="flex items-center gap-3 rounded-lg border border-neutral-200 bg-white p-2 text-sm">
                <span className="w-5 text-right text-xs tabular-nums text-neutral-500">{i + 1}</span>
                <span className="flex-1">{labelOf.get(id) ?? `Category #${id}`}</span>
                <ListControls index={i} length={chosen.length} what={labelOf.get(id) ?? `category ${id}`} onMove={(d) => patch({ categoryIds: move(chosen, i, d) })} onRemove={() => patch({ categoryIds: chosen.filter((x) => x !== id) })} />
              </li>
            ))}
          </ol>
          <select className="w-full rounded-lg border border-neutral-300 bg-white px-3 py-2 text-sm" value="" aria-label="Add a category" onChange={(e) => e.target.value && patch({ categoryIds: [...chosen, Number(e.target.value)] })}>
            <option value="">Add a category…</option>
            {categories
              .filter((c) => !chosen.includes(c.id))
              .map((c) => (
                <option key={c.id} value={c.id}>
                  {c.label}
                </option>
              ))}
          </select>
          {chosen.length === 0 ? <p className="text-sm text-amber-700">With no category chosen, this section is hidden.</p> : null}
        </div>
      ) : null}
    </div>
  )

  const controls: Record<SectionId, ReactNode> = {
    // Opening a banner leaves this screen, which would drop unsaved section changes.
    banners: (
      <div
        onClickCapture={(e) => {
          if (dirty && (e.target as HTMLElement).closest('a') && !window.confirm('Your homepage changes are not saved yet. Leave anyway?')) e.preventDefault()
        }}
      >
        {banners}
      </div>
    ),
    categories: categoryControls,
    top: <ProductPicker label="Top products" options={products} value={config.topIds} onChange={(topIds) => patch({ topIds })} />,
    arrivals: null,
    discounts: (
      <div className="space-y-2">
        <p className="text-sm text-neutral-600">Optional: pin products to show first. A pinned product appears only while it is on sale.</p>
        <ProductPicker label="Pinned discounts" options={products} value={config.pinnedDiscountIds} onChange={(pinnedDiscountIds) => patch({ pinnedDiscountIds })} />
      </div>
    ),
  }

  return (
    <div className="space-y-4">
      {config.order.map((id, i) => {
        const hidden = config.hidden.includes(id)
        return (
          <section key={id} className={`${card} ${hidden ? 'opacity-70' : ''}`} aria-labelledby={`hp-${id}`}>
            <div className="flex flex-wrap items-center gap-3 border-b border-neutral-100 pb-3">
              <div className="flex">
                <button type="button" className={arrow} disabled={i === 0} onClick={() => patch({ order: move(config.order, i, -1) })} aria-label={`Move ${NAMES[id].title} section up`}>
                  <ArrowUp size={16} />
                </button>
                <button type="button" className={arrow} disabled={i === config.order.length - 1} onClick={() => patch({ order: move(config.order, i, 1) })} aria-label={`Move ${NAMES[id].title} section down`}>
                  <ArrowDown size={16} />
                </button>
              </div>
              <div className="min-w-0 flex-1">
                <h2 id={`hp-${id}`} className="text-base font-semibold text-neutral-900">
                  {NAMES[id].title}
                </h2>
                <p className="text-xs text-neutral-500">{NAMES[id].text}</p>
              </div>
              <label className="flex items-center gap-2 text-sm font-medium">
                <input
                  type="checkbox"
                  className="size-4"
                  checked={!hidden}
                  onChange={(e) => patch({ hidden: e.target.checked ? config.hidden.filter((x) => x !== id) : [...config.hidden, id] })}
                />
                Show {NAMES[id].title.toLowerCase()}
              </label>
            </div>
            <div className="space-y-4 pt-4">
              {id !== 'banners' ? (
                <L10nField
                  label={`${NAMES[id].title} heading`}
                  hint={`empty = "${NAMES[id].builtIn}"`}
                  value={config.headings[id] ?? {}}
                  onChange={(h) => patch({ headings: { ...config.headings, [id]: Object.fromEntries(Object.entries(h).map(([l, v]) => [l, (v ?? '').slice(0, HEADING_MAX)])) } })}
                />
              ) : null}
              {controls[id]}
            </div>
          </section>
        )
      })}
      <div className="sticky bottom-0 flex flex-wrap items-center gap-3 border-t border-neutral-200 bg-white/95 py-3">
        <button type="button" className={btn} onClick={save} disabled={pending || !dirty}>
          {pending ? 'Saving…' : 'Save homepage'}
        </button>
        <span className="text-sm text-neutral-600">{dirty ? 'Unsaved changes' : ''}</span>
        {msg ? <Notice kind={msg.kind}>{msg.text}</Notice> : null}
        <button type="button" className="ml-auto text-sm text-neutral-600 underline" onClick={() => patch({ ...DEFAULT_HOMEPAGE })}>
          Reset to default
        </button>
      </div>
    </div>
  )
}
