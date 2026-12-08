'use client'

import { Fragment, useState, useTransition } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { ArrowDown, ArrowUp, ChevronDown, ChevronRight, ImageIcon, Trash2 } from 'lucide-react'
import { bulkProductsAction } from '@/app/admin/actions/products'
import type { ProductRow, ProductRowVariant, ProductSort } from '@/lib/admin/product-list'
import { Badge, Notice, table, td, th } from './ui'
import BulkBar, { type Option } from './BulkBar'
import InlineVariantCell from './InlineVariantCell'
import QuickEditDrawer, { type QuickTarget } from './QuickEditDrawer'
import SkuActions from './SkuActions'

export type Row = Omit<ProductRow, 'updatedAt' | 'createdAt'> & { updated: string }

const sth = `${th} sticky top-0 z-10`

function Completeness({ score, missing }: { score: number; missing: string[] }) {
  const tone = score >= 100 ? 'bg-green-500' : score >= 50 ? 'bg-amber-400' : 'bg-red-400'
  return (
    <div title={missing.length ? `Missing: ${missing.join('; ')}` : 'Complete'} className="w-20">
      <div className="mb-0.5 text-xs font-semibold tabular-nums text-neutral-700">{score}%</div>
      <div className="h-1.5 overflow-hidden rounded-full bg-neutral-100" role="progressbar" aria-label="Completeness" aria-valuenow={score} aria-valuemin={0} aria-valuemax={100}>
        <div className={`h-full ${tone}`} style={{ width: `${score}%` }} />
      </div>
    </div>
  )
}

/** Sortable column header: a link that sorts by this column (toggling direction when already sorted by it). */
export function SortHeader({ col, label, sort, dir, hrefs, className = '' }: { col: ProductSort; label: string; sort: ProductSort; dir: 'asc' | 'desc'; hrefs: Record<ProductSort, string>; className?: string }) {
  const active = sort === col
  return (
    <th scope="col" className={`${sth} ${className}`} aria-sort={active ? (dir === 'asc' ? 'ascending' : 'descending') : undefined}>
      <Link href={hrefs[col]} className={`inline-flex items-center gap-1 rounded transition-colors hover:text-neutral-900 ${active ? 'text-indigo-700' : ''}`}>
        {label}
        {active ? dir === 'asc' ? <ArrowUp size={12} aria-hidden /> : <ArrowDown size={12} aria-hidden /> : null}
      </Link>
    </th>
  )
}

export function Thumb({ src, size = 'size-14' }: { src: string | null; size?: string }) {
  return src ? (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={src} alt="" loading="lazy" className={`${size} shrink-0 rounded-lg border border-neutral-200 bg-white object-contain p-0.5`} />
  ) : (
    <span className={`flex ${size} shrink-0 items-center justify-center rounded-lg border border-dashed border-neutral-300 bg-neutral-50 text-neutral-400`}>
      <ImageIcon size={16} aria-hidden />
    </span>
  )
}

export const Swatch = ({ hex }: { hex: string | null }) =>
  hex ? <span aria-hidden className="h-3.5 w-3.5 shrink-0 rounded-full border border-neutral-300 shadow-inner" style={{ backgroundColor: hex }} /> : null

/** "Brand · Parent › Sub" plus the extra categories. */
export function Placement({ brand, path, extra }: { brand: string | null; path: string; extra: string[] }) {
  return (
    <div className="mt-1 flex flex-wrap items-center gap-1 text-xs text-neutral-600">
      <span className="font-semibold text-neutral-800">{brand ?? 'No brand'}</span>
      <span aria-hidden>·</span>
      <span>{path}</span>
      {extra.map((x) => (
        <span key={x} className="rounded-full border border-neutral-200 bg-neutral-50 px-1.5 text-[11px]" title="Extra category">
          + {x}
        </span>
      ))}
    </div>
  )
}

export function VariantNumbers({ v, lowStockThreshold }: { v: ProductRowVariant; lowStockThreshold: number }) {
  const low = v.stock <= lowStockThreshold
  const who = v.name === v.sku ? v.sku : `${v.name} (${v.sku})`
  if (v.erpManaged) {
    return (
      <>
        <span className="text-right text-xs tabular-nums text-neutral-700" title="Managed in ERP (erp2.zanko.uz)">{v.priceUzs.toLocaleString('en-US')}</span>
        <span className={`text-right text-xs tabular-nums ${low ? 'font-semibold text-amber-700' : 'text-neutral-700'}`} title="Managed in ERP (erp2.zanko.uz)">
          {v.stock} <span className="text-[10px] font-semibold text-indigo-600">ERP</span>
        </span>
      </>
    )
  }
  return (
    <>
      <InlineVariantCell variantId={v.id} field="priceUzs" value={v.priceUzs} label={`Price of ${who}`} />
      <InlineVariantCell variantId={v.id} field="stock" value={v.stock} label={`Stock of ${who}`} low={low} />
    </>
  )
}

const priceRange = (min: number, max: number) => (min === max ? min.toLocaleString('en-US') : `${min.toLocaleString('en-US')} – ${max.toLocaleString('en-US')}`)

/** Grouped view: one row per product; its SKUs open underneath. */
export default function ProductTable({
  rows,
  sort,
  dir,
  sortHrefs,
  lowStockThreshold,
  categories,
  brands,
  promotions,
}: {
  rows: Row[]
  sort: ProductSort
  dir: 'asc' | 'desc'
  sortHrefs: Record<ProductSort, string>
  lowStockThreshold: number
  categories: Option[]
  brands: Option[]
  promotions: Option[]
}) {
  const router = useRouter()
  const [selected, setSelected] = useState<number[]>([])
  const [open, setOpen] = useState<Set<number>>(new Set())
  const [quick, setQuick] = useState<QuickTarget | null>(null)
  const [error, setError] = useState('')
  const [pending, start] = useTransition()
  const visible = new Set(rows.map((r) => r.id))
  const picked = selected.filter((id) => visible.has(id))
  const all = rows.length > 0 && picked.length === rows.length
  const allOpen = rows.every((r) => open.has(r.id))
  const toggle = (id: number) => setSelected((s) => (s.includes(id) ? s.filter((x) => x !== id) : [...s, id]))
  const expand = (id: number) =>
    setOpen((s) => {
      const next = new Set(s)
      if (!next.delete(id)) next.add(id)
      return next
    })
  const titles = Object.fromEntries(rows.map((r) => [r.id, r.title]))

  const remove = (p: Row) => {
    if (!window.confirm(`Delete “${p.title}” and all its SKUs permanently? This cannot be undone.`)) return
    setError('')
    start(async () => {
      const r = await bulkProductsAction([p.id], { type: 'delete' })
      if (r.skipped.length) setError(`${p.title}: ${r.skipped[0].reason}`)
      router.refresh()
    })
  }

  return (
    <>
      <BulkBar selected={picked} titles={titles} categories={categories} brands={brands} promotions={promotions} onDone={() => setSelected([])} />
      {error ? (
        <div className="mb-3">
          <Notice kind="error">{error}</Notice>
        </div>
      ) : null}
      <div className="mb-2 text-right">
        <button type="button" className="text-sm font-semibold text-indigo-700 hover:underline" onClick={() => setOpen(allOpen ? new Set() : new Set(rows.map((r) => r.id)))}>
          {allOpen ? 'Collapse all' : 'Expand all'}
        </button>
      </div>
      <div className="overflow-auto rounded-xl border border-neutral-200 bg-white shadow-xs">
        <table className={table}>
          <thead>
            <tr>
              <th scope="col" className={`${sth} w-10 !pr-1 sm:pl-4`}>
                <input
                  className="size-4 align-middle"
                  type="checkbox"
                  aria-label="Select all products on this page"
                  checked={all}
                  ref={(el) => {
                    if (el) el.indeterminate = picked.length > 0 && !all
                  }}
                  onChange={() => setSelected(all ? [] : rows.map((r) => r.id))}
                />
              </th>
              <SortHeader col="title" label="Product" sort={sort} dir={dir} hrefs={sortHrefs} />
              <SortHeader col="price" label="Price (UZS)" sort={sort} dir={dir} hrefs={sortHrefs} className="hidden text-right md:table-cell" />
              <SortHeader col="stock" label="Stock" sort={sort} dir={dir} hrefs={sortHrefs} className="hidden text-right md:table-cell" />
              <th scope="col" className={`${sth} hidden lg:table-cell`}>
                Completeness
              </th>
              <SortHeader col="updated" label="Updated" sort={sort} dir={dir} hrefs={sortHrefs} className="hidden xl:table-cell" />
              <th scope="col" className={`${sth} w-10`}>
                <span className="sr-only">Actions</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {rows.map((p) => {
              const expanded = open.has(p.id)
              return (
                <Fragment key={p.id}>
                  <tr className={`align-top transition-colors ${picked.includes(p.id) ? 'bg-indigo-50/60' : 'hover:bg-neutral-50'}`}>
                    <td className={`${td} !pr-1 !align-top sm:pl-4`}>
                      <input className="mt-0.5 size-4" type="checkbox" aria-label={`Select ${p.title}`} checked={picked.includes(p.id)} onChange={() => toggle(p.id)} />
                    </td>
                    <td className={`${td} !align-top`}>
                      <div className="flex gap-3">
                        <Thumb src={p.image} />
                        <div className="min-w-0">
                          <Link href={`/admin/products/${p.id}`} className="font-semibold text-neutral-900 underline-offset-2 hover:text-indigo-700 hover:underline">
                            {p.title}
                          </Link>
                          <Placement brand={p.brand} path={p.categoryPath} extra={p.extraCategories} />
                          <div className="mt-1 flex flex-wrap items-center gap-1.5">
                            <Badge tone={p.status === 'PUBLISHED' ? 'green' : 'amber'}>{p.status}</Badge>
                            {p.isDemo ? <Badge tone="blue">Demo</Badge> : null}
                            {p.promo ? <Badge tone="red">Promo: {p.promo}</Badge> : null}
                            {p.stockState === 'out' ? <Badge tone="red">Out of stock</Badge> : p.lowStock ? <Badge tone="amber">Low stock</Badge> : null}
                            <button type="button" aria-expanded={expanded} onClick={() => expand(p.id)} className="inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-xs font-semibold text-indigo-700 hover:bg-indigo-50">
                              {expanded ? <ChevronDown size={14} aria-hidden /> : <ChevronRight size={14} aria-hidden />}
                              {p.variants.length} SKU{p.variants.length === 1 ? '' : 's'}
                            </button>
                          </div>
                          <div className="mt-1 text-xs tabular-nums text-neutral-600 md:hidden">
                            {priceRange(p.minPrice, p.maxPrice)} UZS · {p.totalStock} pcs
                          </div>
                        </div>
                      </div>
                    </td>
                    <td className={`${td} hidden whitespace-nowrap text-right !align-top tabular-nums md:table-cell`}>{p.variants.length ? priceRange(p.minPrice, p.maxPrice) : '—'}</td>
                    <td className={`${td} hidden text-right !align-top tabular-nums md:table-cell`}>{p.totalStock}</td>
                    <td className={`${td} hidden !align-top lg:table-cell`}>
                      <Completeness score={p.completeness} missing={p.missing} />
                    </td>
                    <td className={`${td} hidden whitespace-nowrap !align-top text-xs text-neutral-600 xl:table-cell`}>{p.updated}</td>
                    <td className={`${td} !align-top sm:pr-4`}>
                      <button type="button" onClick={() => remove(p)} disabled={pending} aria-label={`Delete ${p.title}`} title="Delete product" className="rounded-lg p-1.5 text-neutral-600 hover:bg-red-50 hover:text-red-700">
                        <Trash2 size={15} />
                      </button>
                    </td>
                  </tr>
                  {expanded ? (
                    <tr className="bg-neutral-50/70">
                      <td />
                      <td className={td} colSpan={6}>
                        {p.variants.length ? (
                          <ul className="space-y-2" aria-label={`SKUs of ${p.title}`}>
                            {p.variants.map((v) => (
                              <li key={v.id} className="flex flex-wrap items-center gap-x-3 gap-y-1">
                                <span className="flex min-w-[12rem] flex-1 items-center gap-2">
                                  <Thumb src={v.image} size="size-9" />
                                  <Swatch hex={v.colorHex} />
                                  <span className="min-w-0 leading-tight">
                                    <span className="block text-xs font-medium text-neutral-800">{v.name}</span>
                                    {v.name !== v.sku ? <span className="block font-mono text-[10px] text-neutral-500">{v.sku}</span> : null}
                                  </span>
                                </span>
                                <span className="grid grid-cols-[7.5rem_4.5rem] items-center gap-2">
                                  <VariantNumbers v={v} lowStockThreshold={lowStockThreshold} />
                                </span>
                                <SkuActions variant={v} onError={setError} onEdit={() => setQuick({ productId: p.id, title: p.title, images: p.images, variant: v })} />
                              </li>
                            ))}
                          </ul>
                        ) : (
                          <span className="text-xs text-neutral-500">No SKUs. Add one in the product editor.</span>
                        )}
                      </td>
                    </tr>
                  ) : null}
                </Fragment>
              )
            })}
          </tbody>
        </table>
      </div>
      {quick ? <QuickEditDrawer target={quick} onClose={() => setQuick(null)} /> : null}
    </>
  )
}
