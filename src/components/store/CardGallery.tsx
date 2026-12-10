'use client'

import { useRef, useState } from 'react'
import { ChevronLeft, ChevronRight } from 'lucide-react'

/**
 * Product-card photo strip: swipe on touch screens, arrows on hover with a mouse, a segment bar shows
 * which photo is on. The strip sits inside the card's link (a tap still opens the product); the arrows
 * are rendered by the caller outside the link through `controls`, since a button can't live inside <a>.
 * Photos after the next one are not loaded until the shopper gets near them.
 */
export function useCardGallery(count: number) {
  const strip = useRef<HTMLDivElement>(null)
  const [index, setIndex] = useState(0)
  const [reached, setReached] = useState(0)

  const onScroll = () => {
    const el = strip.current
    if (!el || !el.clientWidth) return
    const i = Math.min(count - 1, Math.max(0, Math.round(el.scrollLeft / el.clientWidth)))
    setIndex(i)
    setReached((r) => Math.max(r, i))
  }
  const go = (to: number) => {
    const el = strip.current
    if (!el) return
    const i = (to + count) % count
    setReached((r) => Math.max(r, i))
    el.scrollTo({ left: i * el.clientWidth, behavior: 'smooth' })
  }
  return { strip, index, reached, onScroll, go }
}

type Gallery = ReturnType<typeof useCardGallery>

export function CardPhotos({ images, alt, dim, gallery }: { images: string[]; alt: string; dim: boolean; gallery: Gallery }) {
  const img = `h-full w-full object-contain object-center transition-all duration-500 ease-out group-hover:scale-105 ${dim ? 'opacity-50' : ''}`
  if (images.length < 2) {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img src={images[0]} alt={alt} loading="lazy" className={`p-4 ${img}`} />
    )
  }
  return (
    <>
      <div
        ref={gallery.strip}
        onScroll={gallery.onScroll}
        className="flex h-full w-full snap-x snap-mandatory overflow-x-auto overscroll-x-contain [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
      >
        {images.map((src, i) => (
          <div key={src + i} className="h-full w-full shrink-0 snap-center snap-always p-4">
            {i <= gallery.reached + 1 && (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={src} alt={i === 0 ? alt : ''} loading="lazy" draggable={false} className={img} />
            )}
          </div>
        ))}
      </div>
      <div className="pointer-events-none absolute inset-x-3 bottom-1.5 flex gap-1" aria-hidden>
        {images.map((src, i) => (
          <span key={src + i} className={`h-0.5 flex-1 rounded-full transition-colors ${i === gallery.index ? 'bg-neutral-800' : 'bg-neutral-300/70'}`} />
        ))}
      </div>
    </>
  )
}

/** Previous/next buttons over the photo; only with a mouse (touch screens swipe). */
export function CardPhotoArrows({ count, gallery, prevLabel, nextLabel }: { count: number; gallery: Gallery; prevLabel: string; nextLabel: string }) {
  if (count < 2) return null
  const btn =
    'pointer-events-auto flex h-8 w-8 items-center justify-center rounded-full bg-white/90 text-neutral-800 shadow-sm opacity-0 transition-opacity duration-200 hover:bg-white focus-visible:opacity-100 group-hover:opacity-100'
  return (
    <div className="pointer-events-none absolute inset-x-3 top-3 z-10 flex aspect-square items-center justify-between px-1.5 pointer-coarse:hidden sm:inset-x-4 sm:top-4">
      <button type="button" aria-label={prevLabel} className={btn} onClick={() => gallery.go(gallery.index - 1)}>
        <ChevronLeft size={16} />
      </button>
      <button type="button" aria-label={nextLabel} className={btn} onClick={() => gallery.go(gallery.index + 1)}>
        <ChevronRight size={16} />
      </button>
    </div>
  )
}
