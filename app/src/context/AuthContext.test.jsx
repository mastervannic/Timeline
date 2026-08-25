import { render, screen, waitFor, act } from '@testing-library/react'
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
    // clearAllMocks() only clears call history, not mockReturnValue/
    // mockImplementation overrides set by a previous test (e.g.
    // supabase.from.mockReturnValue(...) below), so re-establish the
    // default `from` behavior here rather than relying on leftover state
    // from whichever test happened to run before.
    supabase.from.mockImplementation(() => ({
      select: vi.fn(() => ({
        eq: vi.fn(() => ({
          single: vi.fn().mockResolvedValue({ data: null, error: null }),
        })),
      })),
    }))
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

  it('ignores a stale profile fetch for a user superseded by a newer session', async () => {
    supabase.auth.getSession.mockResolvedValue({ data: { session: { user: { id: 'user-A' } } } })
    let authChangeCallback
    supabase.auth.onAuthStateChange.mockImplementation((callback) => {
      authChangeCallback = callback
      return { data: { subscription: { unsubscribe: vi.fn() } } }
    })

    // user-A's fetch is slow and manually controlled; user-B's resolves immediately.
    let resolveA
    const pendingA = new Promise((resolve) => {
      resolveA = resolve
    })
    const singleA = vi.fn(() => pendingA)
    const singleB = vi
      .fn()
      .mockResolvedValue({ data: { id: 'user-B', username: 'bob', birthdate: '2000-06-15' }, error: null })

    supabase.from.mockImplementation(() => ({
      select: vi.fn(() => ({
        eq: vi.fn((_col, userId) => ({
          single: userId === 'user-A' ? singleA : singleB,
        })),
      })),
    }))

    render(
      <AuthProvider>
        <TestConsumer />
      </AuthProvider>
    )

    // user-A's fetch has started (and is stuck pending).
    await waitFor(() => expect(singleA).toHaveBeenCalled())

    // user-B signs in before user-A's fetch resolves.
    authChangeCallback('SIGNED_IN', { user: { id: 'user-B' } })

    await waitFor(() => expect(screen.getByText('birthdate: 2000-06-15')).toBeInTheDocument())

    // Now let user-A's stale response resolve; it must not clobber user-B's profile.
    // Use a real macrotask delay (not just microtask ticks) wrapped in act() so
    // that both the promise chain and any resulting React state update/render
    // are fully flushed before we assert on the DOM.
    await act(async () => {
      resolveA({ data: { id: 'user-A', username: 'alice', birthdate: '1994-03-12' }, error: null })
      await new Promise((resolve) => setTimeout(resolve, 10))
    })

    expect(screen.getByText('birthdate: 2000-06-15')).toBeInTheDocument()
    expect(screen.queryByText('birthdate: 1994-03-12')).not.toBeInTheDocument()
  })

  it('resolves profileLoading to false even if the profile fetch throws', async () => {
    supabase.auth.getSession.mockResolvedValue({ data: { session: { user: { id: 'user-1' } } } })
    const single = vi.fn().mockRejectedValue(new Error('network error'))
    supabase.from.mockReturnValue({ select: vi.fn(() => ({ eq: vi.fn(() => ({ single })) })) })

    render(
      <AuthProvider>
        <TestConsumer />
      </AuthProvider>
    )

    await waitFor(() => expect(screen.getByText('logged in as user-1')).toBeInTheDocument())
    expect(screen.getByText('birthdate: none')).toBeInTheDocument()
  })
})
