import { render, screen } from '@testing-library/react'
import { describe, it, expect, vi, beforeEach } from 'vitest'
import App from './App'
import { supabase } from './lib/supabaseClient'

vi.mock('./lib/supabaseClient', () => ({
  supabase: {
    auth: {
      getSession: vi.fn().mockResolvedValue({ data: { session: null } }),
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

describe('App', () => {
  beforeEach(() => {
    // BrowserRouter reads/writes real jsdom history, which persists across
    // tests within this file (a Navigate in one test can leave the next
    // test's render starting from a non-"/" URL). Reset it so each test
    // starts fresh regardless of run order.
    window.history.pushState({}, '', '/')
  })

  it('redirects to login when there is no session', async () => {
    render(<App />)
    expect(await screen.findByText('Log in')).toBeInTheDocument()
  })

  it('redirects to /welcome when logged in with no birthdate set', async () => {
    supabase.auth.getSession.mockResolvedValue({ data: { session: { user: { id: 'user-1' } } } })
    supabase.from.mockReturnValue({
      select: vi.fn(() => ({
        eq: vi.fn(() => ({
          single: vi.fn().mockResolvedValue({ data: { id: 'user-1', username: 'alice', birthdate: null }, error: null }),
        })),
      })),
    })

    render(<App />)

    expect(await screen.findByText('Please enter your date of birth to start your timeline')).toBeInTheDocument()
  })
})
