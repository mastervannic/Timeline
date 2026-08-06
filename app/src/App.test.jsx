import { render, screen, fireEvent } from '@testing-library/react'
import { describe, it, expect } from 'vitest'
import App from './App'

describe('App', () => {
  it('renders the header and timeline', () => {
    render(<App />)
    expect(screen.getByText('Timeline')).toBeInTheDocument()
  })

  it('opens the add-entry form when "+ Add entry" is clicked', () => {
    render(<App />)
    fireEvent.click(screen.getByText('+ Add entry'))
    expect(screen.getByText('Add entry')).toBeInTheDocument()
  })

  it('hides entry visibility badges across the timeline when switching away from Me mode', () => {
    render(<App />)

    // "Public" matches the Header's mode button plus one badge per public
    // seed entry (Born, Graduated university) while in Me mode.
    expect(screen.getAllByText('Public')).toHaveLength(3)

    fireEvent.click(screen.getByRole('button', { name: 'Friend' }))
    // Badges are gone everywhere; only the Header's mode button remains.
    expect(screen.getAllByText('Public')).toHaveLength(1)
  })
})
