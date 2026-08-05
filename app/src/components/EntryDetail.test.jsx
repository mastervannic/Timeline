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

  it('shows the visibility badge when isOwnTimeline is true', () => {
    render(<EntryDetail entry={entry} isOwnTimeline={true} onClose={() => {}} />)
    expect(screen.getByText('Private')).toBeInTheDocument()
  })

  it('hides the visibility badge when isOwnTimeline is false', () => {
    render(<EntryDetail entry={entry} isOwnTimeline={false} onClose={() => {}} />)
    expect(screen.queryByText('Private')).not.toBeInTheDocument()
  })

  it('calls onClose when the Escape key is pressed', () => {
    let closed = false
    render(<EntryDetail entry={entry} onClose={() => { closed = true }} />)
    fireEvent.keyDown(document, { key: 'Escape' })
    expect(closed).toBe(true)
  })

  it('calls onClose when the backdrop is clicked', () => {
    let closed = false
    const { container } = render(<EntryDetail entry={entry} onClose={() => { closed = true }} />)
    fireEvent.click(container.firstChild)
    expect(closed).toBe(true)
  })

  it('does not call onClose when the content card itself is clicked', () => {
    let closed = false
    render(<EntryDetail entry={entry} onClose={() => { closed = true }} />)
    fireEvent.click(screen.getByText('Test entry'))
    expect(closed).toBe(false)
  })

  it('renders the entry image when the entry has media', () => {
    const entryWithMedia = { ...entry, media: [{ type: 'image', url: 'https://example.com/photo.jpg' }] }
    render(<EntryDetail entry={entryWithMedia} onClose={() => {}} />)
    expect(screen.getByRole('img')).toHaveAttribute('src', 'https://example.com/photo.jpg')
  })

  it('renders no image when the entry has no media', () => {
    render(<EntryDetail entry={entry} onClose={() => {}} />)
    expect(screen.queryByRole('img')).not.toBeInTheDocument()
  })
})
