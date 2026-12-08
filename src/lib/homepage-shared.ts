import type { L10n } from '@/lib/localized'

// Client-safe types and defaults of the homepage configuration (Admin › Homepage).

export const SECTION_IDS = ['banners', 'categories', 'top', 'arrivals', 'discounts'] as const
export type SectionId = (typeof SECTION_IDS)[number]

export type HomepageConfig = {
  order: SectionId[]
  hidden: SectionId[]
  /** Custom headings; an empty language keeps the built-in text. */
  headings: Partial<Record<SectionId, L10n>>
  /** null = all top-level categories. */
  categoryIds: number[] | null
  topIds: number[]
  pinnedDiscountIds: number[]
}

export const DEFAULT_HOMEPAGE: HomepageConfig = {
  order: [...SECTION_IDS],
  hidden: [],
  headings: {},
  categoryIds: null,
  topIds: [],
  pinnedDiscountIds: [],
}

export const MAX_PICKS = 24
export const HEADING_MAX = 120
