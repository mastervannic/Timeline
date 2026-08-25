import { describe, it, expect, vi } from 'vitest'
import { createAccountCreatedEntry } from './entries'
import { supabase } from './supabaseClient'

vi.mock('./supabaseClient', () => ({
  supabase: { from: vi.fn() },
}))

describe('createAccountCreatedEntry', () => {
  it('inserts a locked, system-sourced account-created entry', async () => {
    const insert = vi.fn().mockResolvedValue({ error: null })
    supabase.from.mockReturnValue({ insert })

    const result = await createAccountCreatedEntry({ ownerId: 'user-1', date: '2026-08-25' })

    expect(supabase.from).toHaveBeenCalledWith('entries')
    expect(insert).toHaveBeenCalledWith({
      owner_id: 'user-1',
      date: '2026-08-25',
      title: 'Created Timeline Account',
      description: 'The day I started my Timeline.',
      milestone_type: 'milestone',
      visibility: 'private',
      shared_with: [],
      source: 'system',
    })
    expect(result.error).toBeNull()
  })

  it('returns the error if the insert fails', async () => {
    const insert = vi.fn().mockResolvedValue({ error: { message: 'DB down' } })
    supabase.from.mockReturnValue({ insert })

    const result = await createAccountCreatedEntry({ ownerId: 'user-1', date: '2026-08-25' })

    expect(result.error.message).toBe('DB down')
  })
})
