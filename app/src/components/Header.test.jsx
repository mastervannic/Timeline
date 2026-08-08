import { render, screen, fireEvent } from '@testing-library/react'
import { describe, it, expect } from 'vitest'
import Header from './Header'

describe('Header', () => {
  it('renders the app name, contacts button, and add-entry button', () => {
    render(<Header onAddEntry={() => {}} onOpenContacts={() => {}} />)
    expect(screen.getByText('Timeline')).toBeInTheDocument()
    expect(screen.getByText('Contacts')).toBeInTheDocument()
    expect(screen.getByText('+ Add entry')).toBeInTheDocument()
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
