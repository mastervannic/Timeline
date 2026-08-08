import { render, screen } from '@testing-library/react'
import { describe, it, expect, vi } from 'vitest'
import App from './App'
import { supabase } from './lib/supabaseClient'

vi.mock('./lib/supabaseClient', () => ({
  supabase: {
    auth: {
      getSession: vi.fn().mockResolvedValue({ data: { session: null } }),
      onAuthStateChange: vi.fn(() => ({ data: { subscription: { unsubscribe: vi.fn() } } })),
    },
    from: vi.fn(),
  },
}))

describe('App', () => {
  it('redirects to login when there is no session', async () => {
    render(<App />)
    expect(await screen.findByText('Log in')).toBeInTheDocument()
  })
})
