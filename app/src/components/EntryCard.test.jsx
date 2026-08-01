import { render, screen } from '@testing-library/react'
import { describe, it, expect } from 'vitest'
import EntryCard from './EntryCard'

const entry = { id: '1', title: 'Test', date: '2020-01-01', visibility: 'shared' }

describe('EntryCard', () => {
  it('shows the visibility badge when viewerMode is me', () => {
    render(<EntryCard entry={entry} viewerMode="me" onSelect={() => {}} />)
    expect(screen.getByText('Shared')).toBeInTheDocument()
  })

  it('hides the visibility badge when viewerMode is not me', () => {
    render(<EntryCard entry={entry} viewerMode="friend" onSelect={() => {}} />)
    expect(screen.queryByText('Shared')).not.toBeInTheDocument()
  })

  it('renders a thumbnail when the entry has media', () => {
    const entryWithMedia = { ...entry, media: [{ type: 'image', url: 'https://example.com/photo.jpg' }] }
    render(<EntryCard entry={entryWithMedia} viewerMode="me" onSelect={() => {}} />)
    expect(screen.getByRole('img')).toHaveAttribute('src', 'https://example.com/photo.jpg')
  })

  it('renders no thumbnail when the entry has no media', () => {
    render(<EntryCard entry={entry} viewerMode="me" onSelect={() => {}} />)
    expect(screen.queryByRole('img')).not.toBeInTheDocument()
  })
})
