import { render, screen, fireEvent } from '@testing-library/react'
import { describe, it, expect, vi } from 'vitest'
import Header from './Header'
import { logOut } from '../lib/auth'

vi.mock('../lib/auth', () => ({ logOut: vi.fn() }))

describe('Header', () => {
  it('renders the app name, contacts button, add-entry button, and log out button', () => {
    render(<Header onAddEntry={() => {}} onOpenContacts={() => {}} />)
    expect(screen.getByText('Timeline')).toBeInTheDocument()
    expect(screen.getByText('Contacts')).toBeInTheDocument()
    expect(screen.getByText('+ Add entry')).toBeInTheDocument()
    expect(screen.getByText('Log out')).toBeInTheDocument()
  })

  it('calls logOut when the log out button is clicked', () => {
    render(<Header onAddEntry={() => {}} onOpenContacts={() => {}} />)
    fireEvent.click(screen.getByText('Log out'))
    expect(logOut).toHaveBeenCalled()
  })

  it('calls onAddEntry when the add button is clicked', () => {
    let called = false
    render(<Header onAddEntry={() => { called = true }} onOpenContacts={() => {}} />)
    fireEvent.click(screen.getByText('+ Add entry'))
    expect(called).toBe(true)
  })

  it('calls onOpenContacts when the contacts button is clicked', () => {
    let called = false
    render(<Header onAddEntry={() => {}} onOpenContacts={() => { called = true }} />)
    fireEvent.click(screen.getByText('Contacts'))
    expect(called).toBe(true)
  })
})
