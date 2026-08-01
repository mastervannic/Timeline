import { render, screen, fireEvent } from '@testing-library/react'
import { describe, it, expect } from 'vitest'
import { TimelineProvider } from '../context/TimelineContext'
import Header from './Header'

describe('Header', () => {
  it('renders the app name and viewer mode buttons', () => {
    render(
      <TimelineProvider>
        <Header onAddEntry={() => {}} />
      </TimelineProvider>
    )
    expect(screen.getByText('Timeline')).toBeInTheDocument()
    expect(screen.getByText('Me')).toBeInTheDocument()
    expect(screen.getByText('Friend')).toBeInTheDocument()
    expect(screen.getByText('Public')).toBeInTheDocument()
  })

  it('calls onAddEntry when the add button is clicked', () => {
    let called = false
    render(
      <TimelineProvider>
        <Header onAddEntry={() => { called = true }} />
      </TimelineProvider>
    )
    fireEvent.click(screen.getByText('+ Add entry'))
    expect(called).toBe(true)
  })

  it('marks the active viewer mode button with aria-pressed and updates it on click', () => {
    render(
      <TimelineProvider>
        <Header onAddEntry={() => {}} />
      </TimelineProvider>
    )
    expect(screen.getByText('Me')).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByText('Friend')).toHaveAttribute('aria-pressed', 'false')

    fireEvent.click(screen.getByText('Friend'))

    expect(screen.getByText('Me')).toHaveAttribute('aria-pressed', 'false')
    expect(screen.getByText('Friend')).toHaveAttribute('aria-pressed', 'true')
  })
})
