'use client'

import { useState } from 'react'
import Link from 'next/link'
import type { ProductSort } from '@/lib/admin/product-list'
import { Badge, Notice, table, td, th } from './ui'
import { Placement, SortHeader, Swatch, Thumb, VariantNumbers, type Row } from './ProductTable'
import QuickEditDrawer, { type QuickTarget } from './QuickEditDrawer'
import SkuActions from './SkuActions'

/** All SKUs view: one row per SKU. */
export default function SkuTable({ rows, sort, dir, sortHrefs, lowStockThreshold }: { rows: { product: Row; variant: Row['variants'][number] }[]; sort: ProductSort; dir: 'asc' | 'desc'; sortHrefs: Record<ProductSort, string>; lowStockThreshold: number }) {
  const [quick, setQuick] = useState<QuickTarget | null>(null)
  const [error, setError] = useState('')
  return (
    <>
      {error ? (
        <div className="mb-3">
          <Notice kind="error">{error}</Notice>
        </div>
      ) : null}
      <div className="overflow-auto rounded-xl border border-neutral-200 bg-white shadow-xs">
        <table className={table}>
          <thead>
            <tr>
              <SortHeader col="title" label="SKU" sort={sort} dir={dir} hrefs={sortHrefs} />
              <th scope="col" className={`${th} sticky top-0 hidden md:table-cell`}>
                Product
              </th>
              <th scope="col" className={`${th} sticky top-0`}>
                <span className="flex gap-6">
                  <Link href={sortHrefs.price}>Price</Link>
                  <Link href={sortHrefs.stock}>Stock</Link>
                </span>
              </th>
              <th scope="col" className={`${th} sticky top-0`}>
                <span className="sr-only">Actions</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {rows.map(({ product: p, variant: v }) => (
              <tr key={v.id} className="hover:bg-neutral-50">
                <td className={`${td} !pr-1 sm:pl-4`}>
                  <span className="flex items-center gap-2">
                    <span className="hidden sm:block">
                      <Thumb src={v.image} size="size-10" />
                    </span>
                    <Swatch hex={v.colorHex} />
                    <span className="min-w-0 break-all leading-tight">
                      <span className="block font-mono text-xs font-semibold text-neutral-900">{v.sku}</span>
                      <span className="block text-xs text-neutral-600">{v.name}</span>
                      <span className="block break-normal text-xs md:hidden">{p.title}</span>
                    </span>
                  </span>
                </td>
                <td className={`${td} hidden md:table-cell`}>
                  <Link href={`/admin/products/${p.id}`} className="text-sm font-medium underline-offset-2 hover:underline">
                    {p.title}
                  </Link>
                  {p.status !== 'PUBLISHED' ? (
                    <span className="ml-2">
                      <Badge tone="amber">{p.status}</Badge>
                    </span>
                  ) : null}
                  <Placement brand={p.brand} path={p.categoryPath} extra={p.extraCategories} />
                </td>
                <td className={`${td} !px-1`}>
                  <span className="grid w-24 grid-cols-1 items-center gap-1 sm:w-auto sm:grid-cols-[7.5rem_4.5rem] sm:gap-2">
                    <VariantNumbers v={v} lowStockThreshold={lowStockThreshold} />
                  </span>
                </td>
                <td className={`${td} !px-1 sm:!pr-4`}>
                  <SkuActions variant={v} onError={setError} onEdit={() => setQuick({ productId: p.id, title: p.title, images: p.images, variant: v })} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {quick ? <QuickEditDrawer target={quick} onClose={() => setQuick(null)} /> : null}
    </>
  )
}
