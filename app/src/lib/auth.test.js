import { describe, it, expect, vi, beforeEach } from 'vitest'
import { signUp, logIn, logOut, setBirthdate } from './auth'
import { supabase } from './supabaseClient'

vi.mock('./supabaseClient', () => ({
  supabase: {
    auth: {
      signUp: vi.fn(),
      signInWithPassword: vi.fn(),
      signOut: vi.fn(),
    },
    from: vi.fn(),
  },
}))

describe('signUp', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('creates an auth user then inserts a profile row with the chosen username', async () => {
    supabase.auth.signUp.mockResolvedValue({
      data: { user: { id: 'user-1' } },
      error: null,
    })
    const insert = vi.fn().mockResolvedValue({ error: null })
    supabase.from.mockReturnValue({ insert })

    const result = await signUp({ email: 'a@example.com', password: 'hunter22', username: 'alice' })

    expect(supabase.auth.signUp).toHaveBeenCalledWith({ email: 'a@example.com', password: 'hunter22' })
    expect(supabase.from).toHaveBeenCalledWith('profiles')
    expect(insert).toHaveBeenCalledWith({ id: 'user-1', username: 'alice' })
    expect(result.error).toBeNull()
  })

  it('returns the error and does not insert a profile if auth signup fails', async () => {
    supabase.auth.signUp.mockResolvedValue({ data: { user: null }, error: { message: 'Email taken' } })

    const result = await signUp({ email: 'a@example.com', password: 'hunter22', username: 'alice' })

    expect(supabase.from).not.toHaveBeenCalled()
    expect(result.error.message).toBe('Email taken')
  })
})

describe('logIn', () => {
  it('calls signInWithPassword with the given credentials', async () => {
    supabase.auth.signInWithPassword.mockResolvedValue({ data: {}, error: null })
    const result = await logIn({ email: 'a@example.com', password: 'hunter22' })
    expect(supabase.auth.signInWithPassword).toHaveBeenCalledWith({ email: 'a@example.com', password: 'hunter22' })
    expect(result.error).toBeNull()
  })
})

describe('logOut', () => {
  it('calls signOut', async () => {
    supabase.auth.signOut.mockResolvedValue({ error: null })
    await logOut()
    expect(supabase.auth.signOut).toHaveBeenCalled()
  })
})

describe('setBirthdate', () => {
  it('updates the birthdate on the profile row', async () => {
    const eq = vi.fn().mockResolvedValue({ error: null })
    const update = vi.fn(() => ({ eq }))
    supabase.from.mockReturnValue({ update })

    const result = await setBirthdate({ userId: 'user-1', birthdate: '1994-03-12' })

    expect(supabase.from).toHaveBeenCalledWith('profiles')
    expect(update).toHaveBeenCalledWith({ birthdate: '1994-03-12' })
    expect(eq).toHaveBeenCalledWith('id', 'user-1')
    expect(result.error).toBeNull()
  })

  it('returns the error if the update fails', async () => {
    const eq = vi.fn().mockResolvedValue({ error: { message: 'DB down' } })
    supabase.from.mockReturnValue({ update: vi.fn(() => ({ eq })) })

    const result = await setBirthdate({ userId: 'user-1', birthdate: '1994-03-12' })

    expect(result.error.message).toBe('DB down')
  })
})
