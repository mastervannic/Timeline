import { render, screen } from '@testing-library/react'
import { describe, it, expect } from 'vitest'
import { TimelineProvider } from '../context/TimelineContext'
import TimelineView from './TimelineView'

describe('TimelineView', () => {
  it('renders one entry card per visible entry, in chronological order', () => {
    render(
      <TimelineProvider>
        <TimelineView onSelectEntry={() => {}} />
      </TimelineProvider>
    )
    // Seed data's earliest entry is "Born" (1994), latest is "Adopted a cat" (2023)
    const titles = screen.getAllByTestId('entry-title').map((el) => el.textContent)
    expect(titles[0]).toBe('Born')
    expect(titles[titles.length - 1]).toBe('Adopted a cat')
  })

  it('shows a year marker for each distinct year present', () => {
    render(
      <TimelineProvider>
        <TimelineView onSelectEntry={() => {}} />
      </TimelineProvider>
    )
    expect(screen.getByText('1994')).toBeInTheDocument()
    expect(screen.getByText('2023')).toBeInTheDocument()
  })
})
