import { describe, expect, it } from 'vitest'
import { reinsertAt } from '../src/lib/undo'

const a = { id: 'a' }
const b = { id: 'b' }
const c = { id: 'c' }

describe('reinsertAt', () => {
  it('restores an item at its original position', () => {
    expect(reinsertAt([a, c], b, 1)).toEqual([a, b, c])
  })
  it('clamps the position when the list got shorter', () => {
    expect(reinsertAt([a], c, 5)).toEqual([a, c])
    expect(reinsertAt([a], c, -1)).toEqual([c, a])
  })
  it('does not duplicate an item that is already back', () => {
    const list = [a, b]
    expect(reinsertAt(list, b, 0)).toBe(list)
  })
})
