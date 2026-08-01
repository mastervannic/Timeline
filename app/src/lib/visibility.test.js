import { describe, it, expect } from 'vitest'
import { getVisibleEntries, VIEWER_MODES } from './visibility'

const baseEntry = (overrides) => ({
  id: 'e1',
  date: '2020-01-01',
  title: 't',
  description: 'd',
  media: [],
  milestoneType: 'general',
  visibility: 'private',
  sharedWith: [],
  source: 'manual',
  createdAt: '2020-01-01T00:00:00.000Z',
  ...overrides,
})

describe('getVisibleEntries', () => {
  it('Me mode sees every entry regardless of visibility', () => {
    const entries = [
      baseEntry({ id: '1', visibility: 'private' }),
      baseEntry({ id: '2', visibility: 'shared', sharedWith: ['friend-1'] }),
      baseEntry({ id: '3', visibility: 'public' }),
    ]
    const result = getVisibleEntries(entries, VIEWER_MODES.ME, 'friend-1')
    expect(result).toHaveLength(3)
  })

  it('Public mode only sees public entries', () => {
    const entries = [
      baseEntry({ id: '1', visibility: 'private' }),
      baseEntry({ id: '2', visibility: 'shared', sharedWith: ['friend-1'] }),
      baseEntry({ id: '3', visibility: 'public' }),
    ]
    const result = getVisibleEntries(entries, VIEWER_MODES.PUBLIC, 'friend-1')
    expect(result).toEqual([entries[2]])
  })

  it('Friend mode sees public entries plus shared entries where the friend id is included', () => {
    const entries = [
      baseEntry({ id: '1', visibility: 'private' }),
      baseEntry({ id: '2', visibility: 'shared', sharedWith: ['friend-1'] }),
      baseEntry({ id: '3', visibility: 'shared', sharedWith: ['someone-else'] }),
      baseEntry({ id: '4', visibility: 'public' }),
    ]
    const result = getVisibleEntries(entries, VIEWER_MODES.FRIEND, 'friend-1')
    expect(result.map((e) => e.id)).toEqual(['2', '4'])
  })

  it('returns entries sorted chronologically by date ascending', () => {
    const entries = [
      baseEntry({ id: '1', date: '2020-06-01', visibility: 'public' }),
      baseEntry({ id: '2', date: '1999-01-01', visibility: 'public' }),
      baseEntry({ id: '3', date: '2010-03-15', visibility: 'public' }),
    ]
    const result = getVisibleEntries(entries, VIEWER_MODES.ME, 'friend-1')
    expect(result.map((e) => e.id)).toEqual(['2', '3', '1'])
  })

  it('excludes entries with an unknown visibility value in Public mode (fail closed)', () => {
    const entries = [
      baseEntry({ id: '1', visibility: 'weird-unexpected-value' }),
      baseEntry({ id: '2', visibility: 'public' }),
    ]
    const result = getVisibleEntries(entries, VIEWER_MODES.PUBLIC, 'friend-1')
    expect(result.map((e) => e.id)).toEqual(['2'])
  })

  it('excludes entries with an unknown visibility value in Friend mode (fail closed)', () => {
    const entries = [
      baseEntry({ id: '1', visibility: 'weird-unexpected-value', sharedWith: ['friend-1'] }),
      baseEntry({ id: '2', visibility: 'public' }),
    ]
    const result = getVisibleEntries(entries, VIEWER_MODES.FRIEND, 'friend-1')
    expect(result.map((e) => e.id)).toEqual(['2'])
  })

  it('excludes a shared entry with missing/malformed sharedWith instead of throwing', () => {
    const entries = [
      baseEntry({ id: '1', visibility: 'shared', sharedWith: undefined }),
      baseEntry({ id: '2', visibility: 'shared', sharedWith: null }),
      baseEntry({ id: '3', visibility: 'public' }),
    ]
    expect(() => getVisibleEntries(entries, VIEWER_MODES.FRIEND, 'friend-1')).not.toThrow()
    const result = getVisibleEntries(entries, VIEWER_MODES.FRIEND, 'friend-1')
    expect(result.map((e) => e.id)).toEqual(['3'])
  })

  it('excludes shared entries when friendId is undefined, without throwing or accidentally matching', () => {
    const entries = [
      baseEntry({ id: '1', visibility: 'shared', sharedWith: ['friend-1'] }),
      baseEntry({ id: '2', visibility: 'shared', sharedWith: [] }),
      baseEntry({ id: '3', visibility: 'public' }),
    ]
    expect(() => getVisibleEntries(entries, VIEWER_MODES.FRIEND, undefined)).not.toThrow()
    const result = getVisibleEntries(entries, VIEWER_MODES.FRIEND, undefined)
    expect(result.map((e) => e.id)).toEqual(['3'])
  })

  it('returns an empty array for an empty entries list, regardless of viewer mode', () => {
    expect(getVisibleEntries([], VIEWER_MODES.ME, 'friend-1')).toEqual([])
    expect(getVisibleEntries([], VIEWER_MODES.FRIEND, 'friend-1')).toEqual([])
    expect(getVisibleEntries([], VIEWER_MODES.PUBLIC, 'friend-1')).toEqual([])
  })
})
