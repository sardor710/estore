import type { Metadata } from 'next'
import { hasLocale } from 'next-intl'
import { routing } from '@/i18n/routing'
import { pageMetadata } from '@/lib/seo'
import Link from 'next/link'
import { getTranslations, setRequestLocale } from 'next-intl/server'
import { getHomepageSections, type HomeSection } from '@/lib/homepage'
import type { Locale } from '@/i18n/routing'
import { path } from '@/lib/paths'
import HeroBanner from '@/components/store/HeroBanner'
import CategoryTiles from '@/components/store/CategoryTiles'
import ProductGrid from '@/components/store/ProductGrid'
import ProductCard from '@/components/store/ProductCard'
import ProductCarousel from '@/components/store/ProductCarousel'

export const dynamic = 'force-dynamic'

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const { locale } = await params
  if (!hasLocale(routing.locales, locale)) return {}
  const tStore = await getTranslations({ locale, namespace: 'store' })
  const tSeo = await getTranslations({ locale, namespace: 'seo' })
  return pageMetadata({
    locale,
    path: '/',
    title: `${tStore('name')} — ${tStore('tagline')}`,
    description: tSeo('homeDescription'),
    siteName: tStore('name'),
  })
}

export default async function HomePage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale: raw } = await params
  setRequestLocale(raw)
  const locale = raw as Locale
  const t = await getTranslations({ locale, namespace: 'home' })
  const sections = await getHomepageSections(locale)

  const title = (s: HomeSection) =>
    s.heading || t({ banners: 'categoriesTitle', categories: 'categoriesTitle', top: 'topProducts', arrivals: 'newArrivals', discounts: 'onSale' }[s.id])
  const heading = (s: HomeSection) => (
    <h2 id={`${s.id}-h`} className="text-2xl font-extrabold tracking-tight text-neutral-900 sm:text-3xl">
      {title(s)}
    </h2>
  )

  const body = (s: HomeSection) => {
    if (s.id === 'banners') return null
    if (s.id === 'categories') return <CategoryTiles categories={s.categories} locale={locale} />
    if (s.id === 'arrivals') {
      return s.products.length ? <ProductGrid products={s.products} locale={locale} /> : <p className="rounded-2xl bg-neutral-50 px-6 py-10 text-center text-neutral-500">{t('empty')}</p>
    }
    return (
      <ProductCarousel label={title(s)} prevLabel={t('carouselPrev')} nextLabel={t('carouselNext')}>
        {s.products.map((p) => (
          <ProductCard key={p.id} product={p} locale={locale} />
        ))}
      </ProductCarousel>
    )
  }

  return (
    <div className="pb-14 lg:pb-20">
      {sections.map((s) =>
        // The hero spans the full width; every other section sits in the page column.
        s.id === 'banners' ? (
          <div key={s.id} className="mt-14 first:mt-0 lg:mt-20">
            <HeroBanner locale={locale} banners={s.banners} />
          </div>
        ) : (
          <section key={s.id} aria-labelledby={`${s.id}-h`} className="mx-auto mt-14 max-w-7xl px-4 sm:px-6 lg:mt-20 lg:px-8">
            <div className="mb-6 flex items-end justify-between gap-4">
              {heading(s)}
              {s.id === 'discounts' ? (
                <Link href={path(locale, '/sale')} className="shrink-0 text-sm font-semibold text-neutral-900 underline-offset-4 hover:underline">
                  {t('viewAll')}
                </Link>
              ) : null}
            </div>
            {body(s)}
          </section>
        ),
      )}
    </div>
  )
}
