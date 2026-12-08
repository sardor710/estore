'use client'

import { useRef } from 'react'
import { trackKeys, type KeyState } from '@/lib/stable-keys'

/** React keys that stay with their list item through moves, removals and edits. */
export function useStableKeys(items: readonly object[]): string[] {
  const state = useRef<KeyState>({ items: [], keys: [], seq: 0 })
  if (state.current.items !== items) state.current = trackKeys(state.current, items)
  return state.current.keys
}
