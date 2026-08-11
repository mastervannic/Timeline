import { render, screen, fireEvent, waitFor } from '@testing-library/react'
import { MemoryRouter, Routes, Route } from 'react-router-dom'
import { describe, it, expect, vi } from 'vitest'
import SignupForm from './SignupForm'
import { signUp } from '../lib/auth'

vi.mock('../lib/auth', () => ({ signUp: vi.fn() }))

function renderSignupForm() {
  return render(
    <MemoryRouter initialEntries={['/signup']}>
      <Routes>
        <Route path="/signup" element={<SignupForm />} />
        <Route path="/" element={<div>Home page</div>} />
      </Routes>
    </MemoryRouter>
  )
}

describe('SignupForm', () => {
  it('calls signUp with email, password, and username on submit', async () => {
    signUp.mockResolvedValue({ error: null })
    renderSignupForm()

    fireEvent.change(screen.getByLabelText('Username'), { target: { value: 'alice' } })
    fireEvent.change(screen.getByLabelText('Email'), { target: { value: 'a@example.com' } })
    fireEvent.change(screen.getByLabelText('Password'), { target: { value: 'hunter22' } })
    fireEvent.click(screen.getByText('Sign up'))

    await waitFor(() => {
      expect(signUp).toHaveBeenCalledWith({ email: 'a@example.com', password: 'hunter22', username: 'alice' })
    })
  })

  it('navigates to / after a successful signup', async () => {
    signUp.mockResolvedValue({ error: null })
    renderSignupForm()

    fireEvent.change(screen.getByLabelText('Username'), { target: { value: 'alice' } })
    fireEvent.change(screen.getByLabelText('Email'), { target: { value: 'a@example.com' } })
    fireEvent.change(screen.getByLabelText('Password'), { target: { value: 'hunter22' } })
    fireEvent.click(screen.getByText('Sign up'))

    await waitFor(() => expect(screen.getByText('Home page')).toBeInTheDocument())
  })

  it('shows an error message when signUp fails', async () => {
    signUp.mockResolvedValue({ error: { message: 'Username taken' } })
    renderSignupForm()

    fireEvent.change(screen.getByLabelText('Username'), { target: { value: 'alice' } })
    fireEvent.change(screen.getByLabelText('Email'), { target: { value: 'a@example.com' } })
    fireEvent.change(screen.getByLabelText('Password'), { target: { value: 'hunter22' } })
    fireEvent.click(screen.getByText('Sign up'))

    await waitFor(() => expect(screen.getByText('Username taken')).toBeInTheDocument())
  })

  it('does not navigate when signUp fails', async () => {
    signUp.mockResolvedValue({ error: { message: 'Username taken' } })
    renderSignupForm()

    fireEvent.change(screen.getByLabelText('Username'), { target: { value: 'alice' } })
    fireEvent.change(screen.getByLabelText('Email'), { target: { value: 'a@example.com' } })
    fireEvent.change(screen.getByLabelText('Password'), { target: { value: 'hunter22' } })
    fireEvent.click(screen.getByText('Sign up'))

    await waitFor(() => expect(screen.getByText('Username taken')).toBeInTheDocument())
    expect(screen.queryByText('Home page')).not.toBeInTheDocument()
  })
})
