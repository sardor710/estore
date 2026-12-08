'use client'

import { useRouter } from 'next/navigation'

/** Grouped / All SKUs. The choice is remembered in a cookie, which the page reads when the URL says nothing. */
export default function ViewToggle({ view, groupedHref, skusHref }: { view: 'grouped' | 'skus'; groupedHref: string; skusHref: string }) {
  const router = useRouter()
  const choose = (next: 'grouped' | 'skus') => {
    document.cookie = `za_products_view=${next}; path=/admin; max-age=31536000; samesite=lax`
    router.push(next === 'skus' ? skusHref : groupedHref)
    router.refresh()
  }
  const item = (id: 'grouped' | 'skus', label: string) => (
    <button type="button" aria-pressed={view === id} onClick={() => choose(id)} className={`rounded-md px-3 py-1.5 text-sm font-semibold ${view === id ? 'bg-white text-indigo-700 shadow-xs ring-1 ring-neutral-200' : 'text-neutral-600 hover:text-neutral-900'}`}>
      {label}
    </button>
  )
  return (
    <div className="inline-flex gap-0.5 rounded-lg border border-neutral-200 bg-neutral-100 p-0.5" role="group" aria-label="List view">
      {item('grouped', 'Grouped')}
      {item('skus', 'All SKUs')}
    </div>
  )
}
