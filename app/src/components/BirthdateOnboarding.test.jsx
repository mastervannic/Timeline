import { render, screen, fireEvent, waitFor } from '@testing-library/react'
import { MemoryRouter, Routes, Route } from 'react-router-dom'
import { describe, it, expect, vi } from 'vitest'
import BirthdateOnboarding from './BirthdateOnboarding'
import { useAuth } from '../context/AuthContext'
import { setBirthdate } from '../lib/auth'

vi.mock('../context/AuthContext', () => ({
  useAuth: vi.fn(),
}))
vi.mock('../lib/auth', () => ({
  setBirthdate: vi.fn(),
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

    fireEvent.animationEnd(screen.getByRole('status'))
    await waitFor(() => expect(screen.getByText('the timeline')).toBeInTheDocument())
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
})
