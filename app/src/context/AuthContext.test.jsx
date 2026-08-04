import { render, screen, waitFor } from '@testing-library/react'
import { describe, it, expect, vi } from 'vitest'
import { AuthProvider, useAuth } from './AuthContext'
import { supabase } from '../lib/supabaseClient'

vi.mock('../lib/supabaseClient', () => ({
  supabase: {
    auth: {
      getSession: vi.fn(),
      onAuthStateChange: vi.fn(() => ({ data: { subscription: { unsubscribe: vi.fn() } } })),
    },
  },
}))

function TestConsumer() {
  const { session, loading } = useAuth()
  if (loading) return <div>loading</div>
  return <div>{session ? `logged in as ${session.user.id}` : 'logged out'}</div>
}

describe('AuthContext', () => {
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
})
