import { describe, it, expect } from 'vitest'
import { entriesReducer, ADD_ENTRY } from './entriesReducer'

describe('entriesReducer', () => {
  it('adds a new entry to the list', () => {
    const initial = []
    const newEntry = { id: '1', title: 'New memory', date: '2024-01-01' }
    const result = entriesReducer(initial, { type: ADD_ENTRY, payload: newEntry })
    expect(result).toEqual([newEntry])
  })

  it('does not mutate the original array', () => {
    const initial = [{ id: '1', title: 'Existing' }]
    const newEntry = { id: '2', title: 'New' }
    entriesReducer(initial, { type: ADD_ENTRY, payload: newEntry })
    expect(initial).toHaveLength(1)
  })

  it('returns the same state for an unknown action', () => {
    const initial = [{ id: '1', title: 'Existing' }]
    const result = entriesReducer(initial, { type: 'UNKNOWN' })
    expect(result).toBe(initial)
  })
})
