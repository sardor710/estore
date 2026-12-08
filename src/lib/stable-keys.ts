export type KeyState = { items: readonly object[]; keys: string[]; seq: number }

/**
 * Keys that follow list items through moves, removals and in-place edits (a new object at the same position).
 * Needed because the rich-text editor is uncontrolled: a key by position would show another row's text.
 */
export function trackKeys(prev: KeyState, items: readonly object[]): KeyState {
  let seq = prev.seq
  const present = new Set(items)
  const keys = items.map((item, i) => {
    const at = prev.items.indexOf(item)
    if (at >= 0) return prev.keys[at]
    const edited = prev.items.length === items.length && prev.items[i] !== undefined && !present.has(prev.items[i])
    return edited ? prev.keys[i] : `k${++seq}`
  })
  return { items, keys, seq }
}
