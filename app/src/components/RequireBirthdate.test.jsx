import { render, screen } from '@testing-library/react'
import { MemoryRouter, Routes, Route } from 'react-router-dom'
import { describe, it, expect, vi } from 'vitest'
import RequireBirthdate from './RequireBirthdate'
import { useAuth } from '../context/AuthContext'

vi.mock('../context/AuthContext', () => ({
  useAuth: vi.fn(),
}))

function renderWithGuard(initialPath) {
  return render(
    <MemoryRouter initialEntries={[initialPath]}>
      <Routes>
        <Route path="/welcome" element={<div>welcome screen</div>} />
        <Route path="/" element={<RequireBirthdate><div>the timeline</div></RequireBirthdate>} />
      </Routes>
    </MemoryRouter>
  )
}

describe('RequireBirthdate', () => {
  it('renders nothing while the profile is loading', () => {
    useAuth.mockReturnValue({ profile: null, profileLoading: true })
    const { container } = renderWithGuard('/')
    expect(container).toBeEmptyDOMElement()
  })

  it('redirects to /welcome when the profile has no birthdate', () => {
    useAuth.mockReturnValue({ profile: { id: 'u1', birthdate: null }, profileLoading: false })
    renderWithGuard('/')
    expect(screen.getByText('welcome screen')).toBeInTheDocument()
  })

  it('renders children when the profile has a birthdate', () => {
    useAuth.mockReturnValue({ profile: { id: 'u1', birthdate: '1994-03-12' }, profileLoading: false })
    renderWithGuard('/')
    expect(screen.getByText('the timeline')).toBeInTheDocument()
  })
})
