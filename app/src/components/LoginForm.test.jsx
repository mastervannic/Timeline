import { render, screen, fireEvent, waitFor } from '@testing-library/react'
import { describe, it, expect, vi } from 'vitest'
import LoginForm from './LoginForm'
import { logIn } from '../lib/auth'

vi.mock('../lib/auth', () => ({ logIn: vi.fn() }))

describe('LoginForm', () => {
  it('calls logIn with the entered email and password on submit', async () => {
    logIn.mockResolvedValue({ error: null })
    render(<LoginForm />)

    fireEvent.change(screen.getByLabelText('Email'), { target: { value: 'a@example.com' } })
    fireEvent.change(screen.getByLabelText('Password'), { target: { value: 'hunter22' } })
    fireEvent.click(screen.getByText('Log in'))

    await waitFor(() => {
      expect(logIn).toHaveBeenCalledWith({ email: 'a@example.com', password: 'hunter22' })
    })
  })

  it('shows an error message when logIn fails', async () => {
    logIn.mockResolvedValue({ error: { message: 'Invalid credentials' } })
    render(<LoginForm />)

    fireEvent.change(screen.getByLabelText('Email'), { target: { value: 'a@example.com' } })
    fireEvent.change(screen.getByLabelText('Password'), { target: { value: 'wrong' } })
    fireEvent.click(screen.getByText('Log in'))

    await waitFor(() => expect(screen.getByText('Invalid credentials')).toBeInTheDocument())
  })
})
