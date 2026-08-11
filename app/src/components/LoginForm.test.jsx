import { render, screen, fireEvent, waitFor } from '@testing-library/react'
import { MemoryRouter, Routes, Route } from 'react-router-dom'
import { describe, it, expect, vi } from 'vitest'
import LoginForm from './LoginForm'
import { logIn } from '../lib/auth'

vi.mock('../lib/auth', () => ({ logIn: vi.fn() }))

function renderLoginForm() {
  return render(
    <MemoryRouter initialEntries={['/login']}>
      <Routes>
        <Route path="/login" element={<LoginForm />} />
        <Route path="/" element={<div>Home page</div>} />
      </Routes>
    </MemoryRouter>
  )
}

describe('LoginForm', () => {
  it('calls logIn with the entered email and password on submit', async () => {
    logIn.mockResolvedValue({ error: null })
    renderLoginForm()

    fireEvent.change(screen.getByLabelText('Email'), { target: { value: 'a@example.com' } })
    fireEvent.change(screen.getByLabelText('Password'), { target: { value: 'hunter22' } })
    fireEvent.click(screen.getByText('Log in'))

    await waitFor(() => {
      expect(logIn).toHaveBeenCalledWith({ email: 'a@example.com', password: 'hunter22' })
    })
  })

  it('navigates to / after a successful login', async () => {
    logIn.mockResolvedValue({ error: null })
    renderLoginForm()

    fireEvent.change(screen.getByLabelText('Email'), { target: { value: 'a@example.com' } })
    fireEvent.change(screen.getByLabelText('Password'), { target: { value: 'hunter22' } })
    fireEvent.click(screen.getByText('Log in'))

    await waitFor(() => expect(screen.getByText('Home page')).toBeInTheDocument())
  })

  it('shows an error message when logIn fails', async () => {
    logIn.mockResolvedValue({ error: { message: 'Invalid credentials' } })
    renderLoginForm()

    fireEvent.change(screen.getByLabelText('Email'), { target: { value: 'a@example.com' } })
    fireEvent.change(screen.getByLabelText('Password'), { target: { value: 'wrong' } })
    fireEvent.click(screen.getByText('Log in'))

    await waitFor(() => expect(screen.getByText('Invalid credentials')).toBeInTheDocument())
  })

  it('does not navigate when logIn fails', async () => {
    logIn.mockResolvedValue({ error: { message: 'Invalid credentials' } })
    renderLoginForm()

    fireEvent.change(screen.getByLabelText('Email'), { target: { value: 'a@example.com' } })
    fireEvent.change(screen.getByLabelText('Password'), { target: { value: 'wrong' } })
    fireEvent.click(screen.getByText('Log in'))

    await waitFor(() => expect(screen.getByText('Invalid credentials')).toBeInTheDocument())
    expect(screen.queryByText('Home page')).not.toBeInTheDocument()
  })
})
