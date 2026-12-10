'use client'

import { useState } from 'react'
import { ChevronDown, ChevronUp, Play, Plus, Trash2 } from 'lucide-react'
import { MAX_PRODUCT_VIDEOS, parseYouTube, youTubeThumb } from '@/lib/video'
import { btnGhost, btnSm, input } from './ui'
import { move } from './ListControls'

/** YouTube links shown after the photos in the storefront gallery (Shorts play upright). */
export default function VideosEditor({ videos, onChange }: { videos: string[]; onChange: (v: string[]) => void }) {
  const [draft, setDraft] = useState('')
  const [err, setErr] = useState<string | null>(null)
  const full = videos.length >= MAX_PRODUCT_VIDEOS

  const add = () => {
    const v = parseYouTube(draft)
    if (!v) return setErr('Paste a YouTube link (video or Shorts).')
    if (videos.some((u) => parseYouTube(u)?.id === v.id)) return setErr('This video is already added.')
    onChange([...videos, v.url])
    setDraft('')
    setErr(null)
  }

  return (
    <div className="space-y-3">
      <p className="text-sm text-neutral-600">
        YouTube videos appear after the photos in the product gallery. Shorts play upright. Up to {MAX_PRODUCT_VIDEOS}.
      </p>
      {videos.length > 0 && (
        <ul className="space-y-2">
          {videos.map((u, i) => {
            const v = parseYouTube(u)
            return (
              <li key={u + i} className="flex items-center gap-3 rounded-lg border border-neutral-200 bg-white p-2">
                <span className="relative h-12 w-16 shrink-0 overflow-hidden rounded bg-neutral-900">
                  {v && (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={youTubeThumb(v.id)} alt="" className="h-full w-full object-cover" />
                  )}
                  <Play size={14} className="absolute inset-0 m-auto text-white" fill="currentColor" aria-hidden />
                </span>
                <span className="min-w-0 flex-1">
                  <a href={u} target="_blank" rel="noreferrer" className="block truncate text-sm text-indigo-700 hover:underline">
                    {u}
                  </a>
                  <span className="text-xs text-neutral-500">{v?.short ? 'Shorts (vertical)' : 'Video'}</span>
                </span>
                <button type="button" className={`${btnGhost} ${btnSm}`} disabled={i === 0} onClick={() => onChange(move(videos, i, -1))} aria-label="Move up">
                  <ChevronUp size={14} />
                </button>
                <button type="button" className={`${btnGhost} ${btnSm}`} disabled={i === videos.length - 1} onClick={() => onChange(move(videos, i, 1))} aria-label="Move down">
                  <ChevronDown size={14} />
                </button>
                <button type="button" className={`${btnGhost} ${btnSm}`} onClick={() => onChange(videos.filter((_, k) => k !== i))} aria-label="Remove video">
                  <Trash2 size={14} />
                </button>
              </li>
            )
          })}
        </ul>
      )}
      <div className="flex gap-2">
        <input
          className={input}
          value={draft}
          disabled={full}
          placeholder={full ? `Maximum ${MAX_PRODUCT_VIDEOS} videos` : 'https://youtube.com/shorts/… or https://youtu.be/…'}
          onChange={(e) => {
            setDraft(e.target.value)
            setErr(null)
          }}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault()
              add()
            }
          }}
          aria-label="YouTube link"
        />
        <button type="button" className={btnGhost} disabled={full || !draft.trim()} onClick={add}>
          <Plus size={14} /> Add
        </button>
      </div>
      {err && <p className="text-sm text-red-600">{err}</p>}
    </div>
  )
}
