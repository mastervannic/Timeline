import { render, screen, fireEvent } from '@testing-library/react'
import { describe, it, expect } from 'vitest'
import { TimelineProvider, useTimeline } from '../context/TimelineContext'
import TimelineView from './TimelineView'

function AddTestEntryButton({ entry }) {
  const { addEntry } = useTimeline()
  return <button onClick={() => addEntry(entry)}>add {entry.id}</button>
}

const sameYearEntry = (id, date) => ({
  id,
  date,
  title: id,
  description: '',
  media: [],
  milestoneType: 'general',
  visibility: 'public',
  sharedWith: [],
  source: 'manual',
  createdAt: `${date}T00:00:00.000Z`,
})

describe('TimelineView', () => {
  it('renders one entry card per visible entry, in chronological order', () => {
    render(
      <TimelineProvider>
        <TimelineView onSelectEntry={() => {}} isOwnTimeline={true} />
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
        <TimelineView onSelectEntry={() => {}} isOwnTimeline={true} />
      </TimelineProvider>
    )
    expect(screen.getByText('1994')).toBeInTheDocument()
    expect(screen.getByText('2023')).toBeInTheDocument()
  })

  it('renders exactly one year marker for two entries in the same year, not one per entry', () => {
    render(
      <TimelineProvider>
        <AddTestEntryButton entry={sameYearEntry('extra-1', '2030-01-01')} />
        <AddTestEntryButton entry={sameYearEntry('extra-2', '2030-06-01')} />
        <TimelineView onSelectEntry={() => {}} isOwnTimeline={true} />
      </TimelineProvider>
    )
    fireEvent.click(screen.getByText('add extra-1'))
    fireEvent.click(screen.getByText('add extra-2'))

    expect(screen.getAllByText('2030')).toHaveLength(1)
  })

  it('sorts entries by date even when added out of chronological order', () => {
    render(
      <TimelineProvider>
        <AddTestEntryButton entry={sameYearEntry('late-entry', '2029-01-01')} />
        <AddTestEntryButton entry={sameYearEntry('early-entry', '1990-01-01')} />
        <TimelineView onSelectEntry={() => {}} isOwnTimeline={true} />
      </TimelineProvider>
    )
    // Add the later date first, then the earlier date — the reducer only
    // appends, so without TimelineView's own sort, "late-entry" would
    // render before "early-entry".
    fireEvent.click(screen.getByText('add late-entry'))
    fireEvent.click(screen.getByText('add early-entry'))

    const titles = screen.getAllByTestId('entry-title').map((el) => el.textContent)
    expect(titles.indexOf('early-entry')).toBeLessThan(titles.indexOf('late-entry'))
  })
})
