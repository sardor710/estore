'use client'

import { Children, useEffect, useRef, useState, type ReactNode } from 'react'
import { ChevronLeft, ChevronRight } from 'lucide-react'

/** Horizontal, snapping row of product cards: swipe on phones, previous/next buttons on larger screens. */
export default function ProductCarousel({ children, label, prevLabel, nextLabel }: { children: ReactNode; label: string; prevLabel: string; nextLabel: string }) {
  const track = useRef<HTMLUListElement>(null)
  const [edge, setEdge] = useState({ start: true, end: true })

  const measure = () => {
    const el = track.current
    if (el) setEdge({ start: el.scrollLeft <= 1, end: el.scrollLeft + el.clientWidth >= el.scrollWidth - 1 })
  }
  useEffect(() => {
    measure()
    window.addEventListener('resize', measure)
    return () => window.removeEventListener('resize', measure)
  }, [])

  const scroll = (dir: -1 | 1) => track.current?.scrollBy({ left: dir * track.current.clientWidth * 0.9, behavior: 'smooth' })
  const arrow =
    'absolute top-1/2 z-10 hidden size-11 -translate-y-1/2 items-center justify-center rounded-full border border-neutral-200 bg-white text-neutral-900 shadow-md transition hover:bg-neutral-50 disabled:pointer-events-none disabled:opacity-0 sm:flex'

  return (
    <div className="relative">
      <ul ref={track} onScroll={measure} aria-label={label} className="flex snap-x snap-mandatory gap-3 overflow-x-auto pb-2 [scrollbar-width:none] sm:gap-5">
        {Children.map(children, (child) => (
          <li className="flex w-[46%] shrink-0 snap-start sm:w-[31%] lg:w-[23.5%]">
            <div className="h-full w-full">{child}</div>
          </li>
        ))}
      </ul>
      <button type="button" className={`${arrow} -left-3`} onClick={() => scroll(-1)} disabled={edge.start} aria-label={prevLabel}>
        <ChevronLeft size={20} aria-hidden />
      </button>
      <button type="button" className={`${arrow} -right-3`} onClick={() => scroll(1)} disabled={edge.end} aria-label={nextLabel}>
        <ChevronRight size={20} aria-hidden />
      </button>
    </div>
  )
}
