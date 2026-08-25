import { render, screen, fireEvent, waitFor } from '@testing-library/react'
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

  it('renders the timeline when logged in with a birthdate set', async () => {
    supabase.auth.getSession.mockResolvedValue({ data: { session: { user: { id: 'user-1' } } } })

    // Rendering "/" also mounts TimelinePage, which pulls in TimelineContext
    // (supabase.from('entries').select('*').eq('owner_id', ...).order('date', ...))
    // and, for an own-timeline view, contactsApi.listContacts
    // (supabase.from('contacts').select(...).or(...)) — see TimelineContext.jsx
    // and lib/contactsApi.js. Branch on the table name so each caller gets the
    // chain shape it actually calls.
    supabase.from.mockImplementation((table) => {
      if (table === 'profiles') {
        return {
          select: vi.fn(() => ({
            eq: vi.fn(() => ({
              single: vi.fn().mockResolvedValue({
                data: { id: 'user-1', username: 'alice', birthdate: '1994-03-12' },
                error: null,
              }),
            })),
          })),
        }
      }
      if (table === 'entries') {
        return {
          select: vi.fn(() => ({
            eq: vi.fn(() => ({
              order: vi.fn().mockResolvedValue({ data: [], error: null }),
            })),
          })),
        }
      }
      if (table === 'contacts') {
        return {
          select: vi.fn(() => ({
            or: vi.fn().mockResolvedValue({ data: [], error: null }),
          })),
        }
      }
      throw new Error(`Unexpected supabase.from table in test: ${table}`)
    })

    render(<App />)

    // Proves the full ProtectedRoute -> RequireBirthdate -> TimelinePage
    // composition rendered the real timeline, not just "didn't crash": the
    // empty-state copy from TimelineView plus a Born marker derived from the
    // fetched profile's birthdate. Locale-proof: assert on the marker's
    // testid/text rather than the exact formatted date string.
    expect(await screen.findByText('Your timeline starts here')).toBeInTheDocument()
    expect(screen.getByTestId('born-marker')).toHaveTextContent('Born')
    expect(screen.getByTestId('born-marker')).toHaveTextContent('1994')
  })

  it('wires the full onboarding flow: submitting a birthdate creates the account-created entry, celebrates, then lands on the real timeline', async () => {
    supabase.auth.getSession.mockResolvedValue({ data: { session: { user: { id: 'user-1' } } } })

    // Mutable so the profiles mock reflects setBirthdate's write: the first
    // fetchProfile (on session load) must see no birthdate — landing on
    // /welcome — while the later refreshProfile (after submit) must see the
    // saved one, so RequireBirthdate lets the post-celebration navigate to
    // "/" through to TimelinePage instead of bouncing back to /welcome.
    let birthdate = null
    const entriesInsert = vi.fn().mockResolvedValue({ error: null })

    supabase.from.mockImplementation((table) => {
      if (table === 'profiles') {
        return {
          select: vi.fn(() => ({
            eq: vi.fn(() => ({
              single: vi.fn().mockImplementation(() =>
                Promise.resolve({
                  data: { id: 'user-1', username: 'alice', birthdate },
                  error: null,
                })
              ),
            })),
          })),
          update: vi.fn((patch) => ({
            eq: vi.fn().mockImplementation(() => {
              birthdate = patch.birthdate
              return Promise.resolve({ error: null })
            }),
          })),
        }
      }
      if (table === 'entries') {
        return {
          select: vi.fn(() => ({
            eq: vi.fn(() => ({
              order: vi.fn().mockResolvedValue({ data: [], error: null }),
            })),
          })),
          insert: entriesInsert,
        }
      }
      if (table === 'contacts') {
        return {
          select: vi.fn(() => ({
            or: vi.fn().mockResolvedValue({ data: [], error: null }),
          })),
        }
      }
      throw new Error(`Unexpected supabase.from table in test: ${table}`)
    })

    render(<App />)

    // Starts at "/" but has no birthdate yet, so RequireBirthdate bounces to
    // /welcome and BirthdateOnboarding's form renders.
    expect(await screen.findByText('Please enter your date of birth to start your timeline')).toBeInTheDocument()

    fireEvent.change(screen.getByLabelText('Date of birth'), { target: { value: '1994-03-12' } })
    fireEvent.click(screen.getByText('Start my timeline'))

    // Proves the cross-file wiring: submitting the form actually reaches
    // createAccountCreatedEntry's supabase.from('entries').insert(...) call.
    await waitFor(() =>
      expect(entriesInsert).toHaveBeenCalledWith(
        expect.objectContaining({
          owner_id: 'user-1',
          title: 'Created Timeline Account',
          description: 'The day I started my Timeline.',
          milestone_type: 'milestone',
          source: 'system',
        })
      )
    )

    // The celebration screen shows next...
    expect(await screen.findByRole('status')).toBeInTheDocument()

    // ...and completing it (animationend, here, rather than the fallback
    // timer) navigates home to the real timeline, with the Born marker
    // sourced from the now-saved birthdate.
    fireEvent.animationEnd(screen.getByRole('status'))

    expect(await screen.findByText('Your timeline starts here')).toBeInTheDocument()
    expect(screen.getByTestId('born-marker')).toHaveTextContent('Born')
    expect(screen.getByTestId('born-marker')).toHaveTextContent('1994')
  })
})
