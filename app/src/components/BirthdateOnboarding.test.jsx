import { render, screen, fireEvent, waitFor, act } from '@testing-library/react'
import { MemoryRouter, Routes, Route } from 'react-router-dom'
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import BirthdateOnboarding from './BirthdateOnboarding'
import { useAuth } from '../context/AuthContext'
import { setBirthdate } from '../lib/auth'
import { createAccountCreatedEntry } from '../lib/entries'

vi.mock('../context/AuthContext', () => ({
  useAuth: vi.fn(),
}))
vi.mock('../lib/auth', () => ({
  setBirthdate: vi.fn(),
}))
vi.mock('../lib/entries', () => ({
  createAccountCreatedEntry: vi.fn(),
}))

function renderPage() {
  return render(
    <MemoryRouter initialEntries={['/welcome']}>
      <Routes>
        <Route path="/welcome" element={<BirthdateOnboarding />} />
        <Route path="/" element={<div>the timeline</div>} />
      </Routes>
    </MemoryRouter>
  )
}

describe('BirthdateOnboarding', () => {
  beforeEach(() => {
    createAccountCreatedEntry.mockResolvedValue({ error: null })
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it('submits the entered date and shows a success state, then navigates home', async () => {
    const refreshProfile = vi.fn().mockResolvedValue()
    useAuth.mockReturnValue({ session: { user: { id: 'user-1' } }, refreshProfile })
    setBirthdate.mockResolvedValue({ error: null })

    renderPage()
    fireEvent.change(screen.getByLabelText('Date of birth'), { target: { value: '1994-03-12' } })
    fireEvent.click(screen.getByText('Start my timeline'))

    await waitFor(() => expect(setBirthdate).toHaveBeenCalledWith({ userId: 'user-1', birthdate: '1994-03-12' }))
    await waitFor(() => expect(refreshProfile).toHaveBeenCalled())
    expect(await screen.findByRole('status')).toBeInTheDocument()
    expect(screen.getByText(/Happy belated birthday/)).toBeInTheDocument()

    fireEvent.animationEnd(screen.getByRole('status'))
    await waitFor(() => expect(screen.getByText('the timeline')).toBeInTheDocument())
  })

  it('calculates and displays the personalized age message', async () => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date(2026, 2, 15, 12, 0, 0)) // 2026-03-15
    const refreshProfile = vi.fn().mockResolvedValue()
    useAuth.mockReturnValue({ session: { user: { id: 'user-1' } }, refreshProfile })
    setBirthdate.mockResolvedValue({ error: null })

    renderPage()
    fireEvent.change(screen.getByLabelText('Date of birth'), { target: { value: '1994-03-12' } })
    fireEvent.click(screen.getByText('Start my timeline'))

    await act(async () => {
      await Promise.resolve()
      await Promise.resolve()
      await Promise.resolve()
    })

    // Birthdate 1994-03-12, "today" 2026-03-15 -> 32 years and 3 days old.
    expect(screen.getByText("Happy belated birthday! You're 32 years and 3 days old.")).toBeInTheDocument()
  })

  it('shows an error and stays on the page if saving fails', async () => {
    useAuth.mockReturnValue({ session: { user: { id: 'user-1' } }, refreshProfile: vi.fn() })
    setBirthdate.mockResolvedValue({ error: { message: 'DB down' } })

    renderPage()
    fireEvent.change(screen.getByLabelText('Date of birth'), { target: { value: '1994-03-12' } })
    fireEvent.click(screen.getByText('Start my timeline'))

    await waitFor(() => expect(screen.getByText('DB down')).toBeInTheDocument())
    expect(screen.getByLabelText('Date of birth')).toBeInTheDocument()
    expect(screen.queryByRole('status')).not.toBeInTheDocument()
  })

  it('shows an error and re-enables the button if setBirthdate throws', async () => {
    useAuth.mockReturnValue({ session: { user: { id: 'user-1' } }, refreshProfile: vi.fn() })
    setBirthdate.mockRejectedValue(new Error('network down'))

    renderPage()
    fireEvent.change(screen.getByLabelText('Date of birth'), { target: { value: '1994-03-12' } })
    fireEvent.click(screen.getByText('Start my timeline'))

    await waitFor(() =>
      expect(screen.getByText('Something went wrong saving your birthdate. Please try again.')).toBeInTheDocument()
    )
    const button = await screen.findByText('Start my timeline')
    expect(button).not.toBeDisabled()
    expect(screen.queryByRole('status')).not.toBeInTheDocument()
  })

  it('disables the submit button and shows a saving state while the request is in flight', async () => {
    useAuth.mockReturnValue({ session: { user: { id: 'user-1' } }, refreshProfile: vi.fn() })
    let resolveSave
    setBirthdate.mockReturnValue(new Promise((resolve) => { resolveSave = resolve }))

    renderPage()
    fireEvent.change(screen.getByLabelText('Date of birth'), { target: { value: '1994-03-12' } })
    fireEvent.click(screen.getByText('Start my timeline'))

    const button = await screen.findByText('Saving…')
    expect(button).toBeDisabled()

    await act(async () => {
      resolveSave({ error: null })
    })
  })

  it('navigates home via the fallback timer even if animationend never fires', async () => {
    vi.useFakeTimers()
    const refreshProfile = vi.fn().mockResolvedValue()
    useAuth.mockReturnValue({ session: { user: { id: 'user-1' } }, refreshProfile })
    setBirthdate.mockResolvedValue({ error: null })

    renderPage()
    fireEvent.change(screen.getByLabelText('Date of birth'), { target: { value: '1994-03-12' } })
    fireEvent.click(screen.getByText('Start my timeline'))

    // Let the setBirthdate/refreshProfile promise chain resolve without
    // relying on waitFor's real-timer-based polling while timers are faked.
    await act(async () => {
      await Promise.resolve()
      await Promise.resolve()
      await Promise.resolve()
    })

    expect(screen.getByRole('status')).toBeInTheDocument()

    // Deliberately do NOT fire animationend — advance past the fallback
    // timeout instead and confirm navigation still happens.
    await act(async () => {
      vi.advanceTimersByTime(2800)
    })

    expect(screen.getByText('the timeline')).toBeInTheDocument()
  })

  it('creates the "Created Timeline Account" entry after a successful save', async () => {
    const refreshProfile = vi.fn().mockResolvedValue()
    useAuth.mockReturnValue({ session: { user: { id: 'user-1' } }, profile: null, refreshProfile })
    setBirthdate.mockResolvedValue({ error: null })

    renderPage()
    fireEvent.change(screen.getByLabelText('Date of birth'), { target: { value: '1994-03-12' } })
    fireEvent.click(screen.getByText('Start my timeline'))

    await waitFor(() =>
      expect(createAccountCreatedEntry).toHaveBeenCalledWith({
        ownerId: 'user-1',
        date: expect.stringMatching(/^\d{4}-\d{2}-\d{2}$/),
      })
    )
  })

  it('still shows the celebration even if creating the account-created entry fails', async () => {
    const refreshProfile = vi.fn().mockResolvedValue()
    useAuth.mockReturnValue({ session: { user: { id: 'user-1' } }, profile: null, refreshProfile })
    setBirthdate.mockResolvedValue({ error: null })
    createAccountCreatedEntry.mockResolvedValue({ error: { message: 'insert failed' } })

    renderPage()
    fireEvent.change(screen.getByLabelText('Date of birth'), { target: { value: '1994-03-12' } })
    fireEvent.click(screen.getByText('Start my timeline'))

    expect(await screen.findByRole('status')).toBeInTheDocument()
  })

  it('still shows the celebration even if creating the account-created entry throws', async () => {
    const refreshProfile = vi.fn().mockResolvedValue()
    useAuth.mockReturnValue({ session: { user: { id: 'user-1' } }, profile: null, refreshProfile })
    setBirthdate.mockResolvedValue({ error: null })
    createAccountCreatedEntry.mockRejectedValue(new Error('network down'))

    renderPage()
    fireEvent.change(screen.getByLabelText('Date of birth'), { target: { value: '1994-03-12' } })
    fireEvent.click(screen.getByText('Start my timeline'))

    expect(await screen.findByRole('status')).toBeInTheDocument()
  })

  it('redirects to / immediately if the profile already has a birthdate set', async () => {
    useAuth.mockReturnValue({
      session: { user: { id: 'user-1' } },
      profile: { birthdate: '1994-03-12' },
      refreshProfile: vi.fn(),
    })

    renderPage()

    expect(await screen.findByText('the timeline')).toBeInTheDocument()
    expect(screen.queryByLabelText('Date of birth')).not.toBeInTheDocument()
  })

  it('renders nothing while the profile is loading, instead of showing the form or redirecting', () => {
    useAuth.mockReturnValue({
      session: { user: { id: 'user-1' } },
      profile: null,
      profileLoading: true,
      refreshProfile: vi.fn(),
    })

    const { container } = renderPage()

    expect(container).toBeEmptyDOMElement()
    expect(screen.queryByLabelText('Date of birth')).not.toBeInTheDocument()
    expect(screen.queryByText('the timeline')).not.toBeInTheDocument()
  })
})
