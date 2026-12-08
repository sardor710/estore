'use client'

import { useEffect, useId, useRef, type ReactNode } from 'react'
import { X } from 'lucide-react'

/** Native modal dialog (focus trap and Escape included); `side` makes it a panel on the right. */
export default function AdminDialog({ title, onClose, children, side = false }: { title: string; onClose: () => void; children: ReactNode; side?: boolean }) {
  const ref = useRef<HTMLDialogElement>(null)
  const id = useId()
  useEffect(() => {
    const el = ref.current
    if (el && !el.open) el.showModal()
  }, [])
  return (
    <dialog
      ref={ref}
      aria-labelledby={id}
      onClose={onClose}
      className={`overflow-y-auto bg-white p-0 shadow-xl backdrop:bg-neutral-900/40 ${
        side ? 'm-0 ml-auto h-dvh max-h-dvh w-full max-w-md' : 'm-auto max-h-[90dvh] w-[calc(100%-2rem)] max-w-lg rounded-xl'
      }`}
    >
      <div className="sticky top-0 z-10 flex items-center justify-between gap-3 border-b border-neutral-200 bg-white px-4 py-3">
        <h2 id={id} className="text-base font-semibold text-neutral-900">
          {title}
        </h2>
        <button type="button" onClick={onClose} aria-label="Close" className="rounded-lg p-1.5 text-neutral-600 hover:bg-neutral-100">
          <X size={18} />
        </button>
      </div>
      <div className="p-4">{children}</div>
    </dialog>
  )
}
