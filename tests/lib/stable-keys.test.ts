import { describe, it, expect } from 'vitest'
import { trackKeys } from '@/lib/stable-keys'

const a = { n: 'a' }, b = { n: 'b' }, c = { n: 'c' }

describe('trackKeys', () => {
  const start = trackKeys({ items: [], keys: [], seq: 0 }, [a, b, c])
  const [ka, kb, kc] = start.keys

  it('gives distinct keys', () => expect(new Set(start.keys).size).toBe(3))
  it('follows an item that moves', () => expect(trackKeys(start, [b, a, c]).keys).toEqual([kb, ka, kc]))
  it('keeps the others when one is removed', () => expect(trackKeys(start, [a, c]).keys).toEqual([ka, kc]))
  it('keeps the key of an item edited in place', () => expect(trackKeys(start, [a, { n: 'b2' }, c]).keys).toEqual([ka, kb, kc]))
  it('gives an added item a fresh key', () => {
    const next = trackKeys(start, [a, b, c, { n: 'd' }]).keys
    expect(next.slice(0, 3)).toEqual([ka, kb, kc])
    expect(start.keys).not.toContain(next[3])
  })
})
