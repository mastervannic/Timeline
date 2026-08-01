import { render, screen, fireEvent } from '@testing-library/react'
import { describe, it, expect } from 'vitest'
import EntryDetail from './EntryDetail'

const entry = {
  id: '1',
  date: '2020-01-01',
  title: 'Test entry',
  description: 'Full description text',
  media: [],
  visibility: 'private',
}

describe('EntryDetail', () => {
  it('renders the entry title, date, and description', () => {
    render(<EntryDetail entry={entry} onClose={() => {}} />)
    expect(screen.getByText('Test entry')).toBeInTheDocument()
    expect(screen.getByText('2020-01-01')).toBeInTheDocument()
    expect(screen.getByText('Full description text')).toBeInTheDocument()
  })

  it('calls onClose when the close button is clicked', () => {
    let closed = false
    render(<EntryDetail entry={entry} onClose={() => { closed = true }} />)
    fireEvent.click(screen.getByText('Close'))
    expect(closed).toBe(true)
  })
})
