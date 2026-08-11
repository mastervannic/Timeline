import { render, screen, waitFor, fireEvent } from '@testing-library/react'
import { describe, it, expect, vi } from 'vitest'
import { TimelineProvider } from '../context/TimelineContext'
import TimelineView from './TimelineView'
import { supabase } from '../lib/supabaseClient'

vi.mock('../lib/supabaseClient', () => ({
  supabase: { from: vi.fn() },
}))

const entry = (id, date, title) => ({
  id,
  date,
  title,
  description: '',
  media: [],
  milestoneType: 'general',
  visibility: 'public',
  sharedWith: [],
  source: 'manual',
  createdAt: `${date}T00:00:00.000Z`,
})

// Mocks a single fetch of `.select('*').eq('owner_id', ...).order('date', ...)`
// returning `rows` verbatim — i.e. NOT re-sorted here — so that any test
// relying on chronological order is actually exercising TimelineView's own
// sort, not the mock's.
function mockEntriesResponse(rows) {
  const order = vi.fn().mockResolvedValue({ data: rows, error: null })
  const eq = vi.fn(() => ({ order }))
  const select = vi.fn(() => ({ eq }))
  supabase.from.mockReturnValue({ select })
}

describe('TimelineView', () => {
  it('renders one entry card per entry, in chronological order', async () => {
    mockEntriesResponse([
      entry('seed-1', '1994-03-12', 'Born'),
      entry('seed-4', '2018-11-05', 'Graduated university'),
      entry('seed-5', '2023-07-14', 'Adopted a cat'),
    ])

    render(
      <TimelineProvider ownerId="owner-1">
        <TimelineView onSelectEntry={() => {}} isOwnTimeline={true} />
      </TimelineProvider>
    )

    await waitFor(() => expect(screen.getAllByTestId('entry-title')).toHaveLength(3))
    const titles = screen.getAllByTestId('entry-title').map((el) => el.textContent)
    expect(titles[0]).toBe('Born')
    expect(titles[titles.length - 1]).toBe('Adopted a cat')
  })

  it('shows a year marker for each distinct year present', async () => {
    mockEntriesResponse([
      entry('seed-1', '1994-03-12', 'Born'),
      entry('seed-5', '2023-07-14', 'Adopted a cat'),
    ])

    render(
      <TimelineProvider ownerId="owner-1">
        <TimelineView onSelectEntry={() => {}} isOwnTimeline={true} />
      </TimelineProvider>
    )

    await waitFor(() => expect(screen.getByText('1994')).toBeInTheDocument())
    expect(screen.getByText('2023')).toBeInTheDocument()
  })

  it('renders exactly one year marker for two entries in the same year, not one per entry', async () => {
    mockEntriesResponse([
      entry('extra-1', '2030-01-01', 'extra-1'),
      entry('extra-2', '2030-06-01', 'extra-2'),
    ])

    render(
      <TimelineProvider ownerId="owner-1">
        <TimelineView onSelectEntry={() => {}} isOwnTimeline={true} />
      </TimelineProvider>
    )

    await waitFor(() => expect(screen.getAllByTestId('entry-title')).toHaveLength(2))
    expect(screen.getAllByText('2030')).toHaveLength(1)
  })

  it('sorts entries by date even when the fetched rows arrive out of chronological order', async () => {
    // The mock returns rows out of order — without TimelineView's own sort,
    // "late-entry" would render before "early-entry".
    mockEntriesResponse([
      entry('late-entry', '2029-01-01', 'late-entry'),
      entry('early-entry', '1990-01-01', 'early-entry'),
    ])

    render(
      <TimelineProvider ownerId="owner-1">
        <TimelineView onSelectEntry={() => {}} isOwnTimeline={true} />
      </TimelineProvider>
    )

    await waitFor(() => expect(screen.getAllByTestId('entry-title')).toHaveLength(2))
    const titles = screen.getAllByTestId('entry-title').map((el) => el.textContent)
    expect(titles.indexOf('early-entry')).toBeLessThan(titles.indexOf('late-entry'))
  })

  it('shows an empty state with a CTA on your own empty timeline', async () => {
    mockEntriesResponse([])
    let addClicked = false

    render(
      <TimelineProvider ownerId="owner-1">
        <TimelineView onSelectEntry={() => {}} isOwnTimeline={true} onAddEntry={() => { addClicked = true }} />
      </TimelineProvider>
    )

    const cta = await screen.findByText('+ Add your first entry')
    expect(screen.getByText('Your timeline starts here')).toBeInTheDocument()
    fireEvent.click(cta)
    expect(addClicked).toBe(true)
  })

  it('shows a neutral empty message, no CTA, on someone else\'s empty timeline', async () => {
    mockEntriesResponse([])

    render(
      <TimelineProvider ownerId="owner-1">
        <TimelineView onSelectEntry={() => {}} isOwnTimeline={false} />
      </TimelineProvider>
    )

    await screen.findByText('No entries to show.')
    expect(screen.queryByText('+ Add your first entry')).not.toBeInTheDocument()
  })
})
