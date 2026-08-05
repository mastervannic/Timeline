import { render, screen } from '@testing-library/react'
import { describe, it, expect } from 'vitest'
import EntryCard from './EntryCard'

const entry = { id: '1', title: 'Test', date: '2020-01-01', visibility: 'shared' }

describe('EntryCard', () => {
  it('shows the visibility badge when isOwnTimeline is true', () => {
    render(<EntryCard entry={entry} isOwnTimeline={true} onSelect={() => {}} />)
    expect(screen.getByText('Shared')).toBeInTheDocument()
  })

  it('hides the visibility badge when isOwnTimeline is false', () => {
    render(<EntryCard entry={entry} isOwnTimeline={false} onSelect={() => {}} />)
    expect(screen.queryByText('Shared')).not.toBeInTheDocument()
  })

  it('renders a thumbnail when the entry has media', () => {
    const entryWithMedia = { ...entry, media: [{ type: 'image', url: 'https://example.com/photo.jpg' }] }
    render(<EntryCard entry={entryWithMedia} isOwnTimeline={true} onSelect={() => {}} />)
    expect(screen.getByRole('img')).toHaveAttribute('src', 'https://example.com/photo.jpg')
  })

  it('renders no thumbnail when the entry has no media', () => {
    render(<EntryCard entry={entry} isOwnTimeline={true} onSelect={() => {}} />)
    expect(screen.queryByRole('img')).not.toBeInTheDocument()
  })
})
