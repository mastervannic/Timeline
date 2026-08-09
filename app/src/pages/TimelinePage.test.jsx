import { render, screen, fireEvent, waitFor } from '@testing-library/react'
import { MemoryRouter, Routes, Route, useNavigate } from 'react-router-dom'
import { describe, it, expect, vi, beforeEach } from 'vitest'
import TimelinePage from './TimelinePage'
import { useAuth } from '../context/AuthContext'
import { supabase } from '../lib/supabaseClient'
import * as contactsApi from '../lib/contactsApi'

vi.mock('../context/AuthContext', () => ({
  useAuth: vi.fn(),
}))
vi.mock('../lib/supabaseClient', () => ({
  supabase: { from: vi.fn() },
}))
vi.mock('../lib/contactsApi')

function mockSelectChain(resolvedRows) {
  const order = vi.fn().mockResolvedValue({ data: resolvedRows, error: null })
  const eq = vi.fn(() => ({ order }))
  const select = vi.fn(() => ({ eq }))
  return { select, eq, order }
}

function renderPage() {
  return render(
    <MemoryRouter initialEntries={['/']}>
      <Routes>
        <Route path="/" element={<TimelinePage />} />
        <Route path="/u/:username" element={<TimelinePage />} />
      </Routes>
    </MemoryRouter>
  )
}

function renderAtPath(path) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path="/" element={<TimelinePage />} />
        <Route path="/u/:username" element={<TimelinePage />} />
      </Routes>
    </MemoryRouter>
  )
}

describe('TimelinePage — addEntry failure/success handling', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    useAuth.mockReturnValue({ session: { user: { id: 'owner-1' } }, loading: false })
    contactsApi.listContacts.mockResolvedValue([])
  })

  it('keeps the add-entry form open and shows an error when addEntry fails', async () => {
    const chain = mockSelectChain([])
    const insert = vi.fn().mockResolvedValue({ error: { message: 'Insert failed' } })
    supabase.from.mockReturnValue({ select: chain.select, insert })

    renderPage()
    fireEvent.click(await screen.findByText('+ Add entry'))

    fireEvent.change(screen.getByLabelText('Title'), { target: { value: 'Test entry' } })
    fireEvent.change(screen.getByLabelText('Date'), { target: { value: '2024-01-01' } })
    fireEvent.click(screen.getByText('Save'))

    await waitFor(() => expect(screen.getByText('Insert failed')).toBeInTheDocument())
    // The form is still open — Title field is still present.
    expect(screen.getByLabelText('Title')).toBeInTheDocument()
  })

  it('closes the add-entry form after a successful addEntry', async () => {
    const chain = mockSelectChain([])
    const insert = vi.fn().mockResolvedValue({ error: null })
    supabase.from.mockReturnValue({ select: chain.select, insert })

    renderPage()
    fireEvent.click(await screen.findByText('+ Add entry'))

    fireEvent.change(screen.getByLabelText('Title'), { target: { value: 'Test entry' } })
    fireEvent.change(screen.getByLabelText('Date'), { target: { value: '2024-01-01' } })
    fireEvent.click(screen.getByText('Save'))

    await waitFor(() => expect(screen.queryByLabelText('Title')).not.toBeInTheDocument())
  })
})

describe('TimelinePage — /u/:username resolution', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    useAuth.mockReturnValue({ session: { user: { id: 'owner-1' } }, loading: false })
    contactsApi.listContacts.mockResolvedValue([])
  })

  it('resolves the username to a profile id and renders the timeline', async () => {
    contactsApi.getProfileByUsername.mockResolvedValue({ id: 'bob-id', username: 'bob' })
    const chain = mockSelectChain([])
    supabase.from.mockReturnValue({ select: chain.select })

    renderAtPath('/u/bob')

    await waitFor(() => expect(contactsApi.getProfileByUsername).toHaveBeenCalledWith('bob'))
    // Own-timeline-only chrome (Add entry button) must not render for
    // someone else's timeline.
    await waitFor(() => expect(screen.queryByText('Loading...')).not.toBeInTheDocument())
    expect(screen.queryByText('+ Add entry')).not.toBeInTheDocument()
  })

  it('shows "User not found." when the username lookup fails', async () => {
    contactsApi.getProfileByUsername.mockRejectedValue(new Error('no rows'))

    renderAtPath('/u/nobody')

    expect(await screen.findByText('User not found.')).toBeInTheDocument()
  })

  it('resolves the new profile correctly when navigating directly between two usernames', async () => {
    // Regression test for the stale-ownerId concern: without remounting
    // on username change, a prior profile's resolved state could
    // theoretically linger for a render before the new lookup settles.
    // TimelinePage force-remounts via `key={username}` specifically to
    // rule this out structurally.
    contactsApi.getProfileByUsername.mockImplementation((username) => {
      if (username === 'bob') return Promise.resolve({ id: 'bob-id' })
      if (username === 'carol') return Promise.resolve({ id: 'carol-id' })
      return Promise.reject(new Error('unknown user'))
    })
    const chain = mockSelectChain([])
    supabase.from.mockReturnValue({ select: chain.select })

    function NavigateTo({ to, children }) {
      const navigate = useNavigate()
      return <button onClick={() => navigate(to)}>{children}</button>
    }

    render(
      <MemoryRouter initialEntries={['/u/bob']}>
        <NavigateTo to="/u/carol">go to carol</NavigateTo>
        <Routes>
          <Route path="/u/:username" element={<TimelinePage />} />
        </Routes>
      </MemoryRouter>
    )

    await waitFor(() => expect(contactsApi.getProfileByUsername).toHaveBeenCalledWith('bob'))
    await waitFor(() => expect(screen.queryByText('Loading...')).not.toBeInTheDocument())

    fireEvent.click(screen.getByText('go to carol'))

    await waitFor(() => expect(contactsApi.getProfileByUsername).toHaveBeenCalledWith('carol'))
    await waitFor(() => expect(screen.queryByText('Loading...')).not.toBeInTheDocument())
    expect(screen.queryByText('User not found.')).not.toBeInTheDocument()
  })
})
