import { describe, it, expect, vi, beforeEach } from 'vitest'
import {
  searchUsersByUsername,
  sendContactRequest,
  listContacts,
  acceptContact,
  declineContact,
  getProfileByUsername,
} from './contactsApi'
import { supabase } from './supabaseClient'

vi.mock('./supabaseClient', () => ({
  supabase: { from: vi.fn() },
}))

describe('contactsApi', () => {
  beforeEach(() => vi.clearAllMocks())

  it('searchUsersByUsername queries profiles with ilike', async () => {
    const limit = vi.fn().mockResolvedValue({ data: [{ id: 'u2', username: 'bob' }], error: null })
    const ilike = vi.fn(() => ({ limit }))
    const select = vi.fn(() => ({ ilike }))
    supabase.from.mockReturnValue({ select })

    const result = await searchUsersByUsername('bo')

    expect(supabase.from).toHaveBeenCalledWith('profiles')
    expect(ilike).toHaveBeenCalledWith('username', '%bo%')
    expect(result).toEqual([{ id: 'u2', username: 'bob' }])
  })

  it('sendContactRequest inserts a pending contact row', async () => {
    const insert = vi.fn().mockResolvedValue({ error: null })
    supabase.from.mockReturnValue({ insert })

    await sendContactRequest({ requesterId: 'u1', addresseeId: 'u2' })

    expect(insert).toHaveBeenCalledWith({ requester_id: 'u1', addressee_id: 'u2', status: 'pending' })
  })

  it('listContacts fetches all contact rows involving the given user, with both usernames embedded', async () => {
    const or = vi.fn().mockResolvedValue({ data: [], error: null })
    const select = vi.fn(() => ({ or }))
    supabase.from.mockReturnValue({ select })

    await listContacts('u1')

    expect(select).toHaveBeenCalledWith(
      'id, status, requester_id, addressee_id, requester:profiles!contacts_requester_id_fkey(username), addressee:profiles!contacts_addressee_id_fkey(username)'
    )
    expect(or).toHaveBeenCalledWith('requester_id.eq.u1,addressee_id.eq.u1')
  })

  it('acceptContact updates status to accepted', async () => {
    const eq = vi.fn().mockResolvedValue({ error: null })
    const update = vi.fn(() => ({ eq }))
    supabase.from.mockReturnValue({ update })

    await acceptContact('contact-1')

    expect(update).toHaveBeenCalledWith({ status: 'accepted' })
    expect(eq).toHaveBeenCalledWith('id', 'contact-1')
  })

  it('declineContact deletes the row', async () => {
    const eq = vi.fn().mockResolvedValue({ error: null })
    const del = vi.fn(() => ({ eq }))
    supabase.from.mockReturnValue({ delete: del })

    await declineContact('contact-1')

    expect(del).toHaveBeenCalled()
    expect(eq).toHaveBeenCalledWith('id', 'contact-1')
  })

  it('getProfileByUsername fetches a single profile by username, including birthdate', async () => {
    const single = vi.fn().mockResolvedValue({ data: { id: 'u2', username: 'bob', birthdate: '1994-03-12' }, error: null })
    const eq = vi.fn(() => ({ single }))
    const select = vi.fn(() => ({ eq }))
    supabase.from.mockReturnValue({ select })

    const result = await getProfileByUsername('bob')

    expect(select).toHaveBeenCalledWith('id, username, birthdate')
    expect(eq).toHaveBeenCalledWith('username', 'bob')
    expect(result).toEqual({ id: 'u2', username: 'bob', birthdate: '1994-03-12' })
  })
})
