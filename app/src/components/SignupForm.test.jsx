import { render, screen, fireEvent, waitFor } from '@testing-library/react'
import { describe, it, expect, vi } from 'vitest'
import SignupForm from './SignupForm'
import { signUp } from '../lib/auth'

vi.mock('../lib/auth', () => ({ signUp: vi.fn() }))

describe('SignupForm', () => {
  it('calls signUp with email, password, and username on submit', async () => {
    signUp.mockResolvedValue({ error: null })
    render(<SignupForm />)

    fireEvent.change(screen.getByLabelText('Username'), { target: { value: 'alice' } })
    fireEvent.change(screen.getByLabelText('Email'), { target: { value: 'a@example.com' } })
    fireEvent.change(screen.getByLabelText('Password'), { target: { value: 'hunter22' } })
    fireEvent.click(screen.getByText('Sign up'))

    await waitFor(() => {
      expect(signUp).toHaveBeenCalledWith({ email: 'a@example.com', password: 'hunter22', username: 'alice' })
    })
  })

  it('shows an error message when signUp fails', async () => {
    signUp.mockResolvedValue({ error: { message: 'Username taken' } })
    render(<SignupForm />)

    fireEvent.change(screen.getByLabelText('Username'), { target: { value: 'alice' } })
    fireEvent.change(screen.getByLabelText('Email'), { target: { value: 'a@example.com' } })
    fireEvent.change(screen.getByLabelText('Password'), { target: { value: 'hunter22' } })
    fireEvent.click(screen.getByText('Sign up'))

    await waitFor(() => expect(screen.getByText('Username taken')).toBeInTheDocument())
  })
})
