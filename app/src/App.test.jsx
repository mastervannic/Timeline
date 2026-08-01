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
})
