import { render, screen, waitFor } from '@testing-library/react'
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { AuthProvider, useAuth } from './AuthContext'
import { supabase } from '../lib/supabaseClient'

vi.mock('../lib/supabaseClient', () => ({
  supabase: {
    auth: {
      getSession: vi.fn(),
      onAuthStateChange: vi.fn(() => ({ data: { subscription: { unsubscribe: vi.fn() } } })),
    },
    from: vi.fn(() => ({
      select: vi.fn(() => ({
        eq: vi.fn(() => ({
          single: vi.fn().mockResolvedValue({ data: null, error: null }),
        })),
      })),
    })),
  },
}))

function TestConsumer() {
  const { session, loading, profile, profileLoading } = useAuth()
  if (loading) return <div>loading</div>
  if (session && profileLoading) return <div>loading profile</div>
  return (
    <div>
      {session ? `logged in as ${session.user.id}` : 'logged out'}
      {session && <div>birthdate: {profile?.birthdate ?? 'none'}</div>}
    </div>
  )
}

describe('AuthContext', () => {
  beforeEach(() => {
    // Clear call/result history (but not the mock implementations set up in
    // the vi.mock factory above) so that assertions like
    // `expect(supabase.from).not.toHaveBeenCalled()` in one test aren't
    // tripped up by calls made from an earlier test in this file.
    vi.clearAllMocks()
  })

  it('exposes the current session once loaded', async () => {
    supabase.auth.getSession.mockResolvedValue({ data: { session: { user: { id: 'user-1' } } } })

    render(
      <AuthProvider>
        <TestConsumer />
      </AuthProvider>
    )

    await waitFor(() => expect(screen.getByText('logged in as user-1')).toBeInTheDocument())
  })

  it('shows logged out when there is no session', async () => {
    supabase.auth.getSession.mockResolvedValue({ data: { session: null } })

    render(
      <AuthProvider>
        <TestConsumer />
      </AuthProvider>
    )

    await waitFor(() => expect(screen.getByText('logged out')).toBeInTheDocument())
  })

  it('stops loading (logged out) if getSession rejects', async () => {
    supabase.auth.getSession.mockRejectedValue(new Error('network error'))

    render(
      <AuthProvider>
        <TestConsumer />
      </AuthProvider>
    )

    await waitFor(() => expect(screen.getByText('logged out')).toBeInTheDocument())
  })

  it('updates the session when onAuthStateChange fires', async () => {
    supabase.auth.getSession.mockResolvedValue({ data: { session: null } })
    let authChangeCallback
    supabase.auth.onAuthStateChange.mockImplementation((callback) => {
      authChangeCallback = callback
      return { data: { subscription: { unsubscribe: vi.fn() } } }
    })

    render(
      <AuthProvider>
        <TestConsumer />
      </AuthProvider>
    )

    await waitFor(() => expect(screen.getByText('logged out')).toBeInTheDocument())

    authChangeCallback('SIGNED_IN', { user: { id: 'user-2' } })

    await waitFor(() => expect(screen.getByText('logged in as user-2')).toBeInTheDocument())
  })

  it('fetches and exposes the profile once a session exists', async () => {
    supabase.auth.getSession.mockResolvedValue({ data: { session: { user: { id: 'user-1' } } } })
    const single = vi.fn().mockResolvedValue({ data: { id: 'user-1', username: 'alice', birthdate: '1994-03-12' }, error: null })
    supabase.from.mockReturnValue({ select: vi.fn(() => ({ eq: vi.fn(() => ({ single })) })) })

    render(
      <AuthProvider>
        <TestConsumer />
      </AuthProvider>
    )

    await waitFor(() => expect(screen.getByText('birthdate: 1994-03-12')).toBeInTheDocument())
  })

  it('does not fetch a profile when there is no session', async () => {
    supabase.auth.getSession.mockResolvedValue({ data: { session: null } })

    render(
      <AuthProvider>
        <TestConsumer />
      </AuthProvider>
    )

    await waitFor(() => expect(screen.getByText('logged out')).toBeInTheDocument())
    expect(supabase.from).not.toHaveBeenCalled()
  })
})
