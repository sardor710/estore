'use client'

import dynamic from 'next/dynamic'
import { useRef, useState } from 'react'
import { locales, type Locale } from '@/i18n/routing'
import type { L10n } from '@/lib/localized'
import { editedValue, plainToHtml } from '@/lib/rich-text'

// CKEditor touches the DOM and is large: client-only, fetched when the field first renders.
const RichTextEditor = dynamic(() => import('./RichTextEditor'), {
  ssr: false,
  loading: () => <div className="h-60 animate-pulse rounded-lg border border-neutral-200 bg-neutral-50" aria-busy="true" />,
})

/** One translatable rich-text value, edited through uz / ru / en tabs (mirrors L10nField). */
export default function L10nRichField({
  label,
  value,
  onChange,
  minHeight,
  compact,
}: {
  label: string
  value: L10n
  onChange: (next: L10n) => void
  minHeight?: number
  compact?: boolean
}) {
  const [active, setActive] = useState<Locale>('en')
  return (
    <div>
      <div className="mb-1 flex justify-end">
        <div role="tablist" aria-label={`${label} language`} className="inline-flex shrink-0 gap-0.5 rounded-lg border border-neutral-200 bg-neutral-50 p-0.5">
          {locales.map((l) => {
            const filled = Boolean(value[l]?.trim())
            return (
              <button
                key={l}
                type="button"
                role="tab"
                aria-selected={active === l}
                onClick={() => setActive(l)}
                className={`inline-flex items-center rounded-md px-2 py-0.5 text-xs font-semibold uppercase transition-colors ${
                  active === l ? 'bg-white text-indigo-700 shadow-xs ring-1 ring-neutral-200' : 'text-neutral-600 hover:bg-white/70 hover:text-neutral-900'
                }`}
              >
                {l}
                <span className={`ml-1 inline-block h-1.5 w-1.5 rounded-full ${filled ? 'bg-green-500' : 'bg-neutral-300 ring-1 ring-inset ring-neutral-400/40'}`} aria-hidden />
                <span className="sr-only">{filled ? ' (filled)' : ' (empty)'}</span>
              </button>
            )
          })}
        </div>
      </div>
      {/* key remounts the editor with the other language's content; the editor shows its own label. */}
      <LocaleEditor key={active} text={value[active] ?? ''} onChange={(next) => onChange({ ...value, [active]: next })} label={`${label} (${active})`} minHeight={minHeight} compact={compact} />
    </div>
  )
}

/**
 * One language's editor. It remembers the string it was opened with, so legacy plain text is only converted to HTML
 * when somebody actually changes it.
 */
function LocaleEditor({ text, onChange, label, minHeight, compact }: { text: string; onChange: (next: string) => void; label: string; minHeight?: number; compact?: boolean }) {
  const [original] = useState(text)
  const [seed] = useState(() => plainToHtml(text))
  const initial = useRef(seed)
  return (
    <RichTextEditor
      value={seed}
      onReady={(html) => {
        initial.current = html
      }}
      onChange={(html) => onChange(editedValue(original, initial.current, html))}
      label={label}
      minHeight={minHeight}
      compact={compact}
    />
  )
}
