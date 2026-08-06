import { render, screen, fireEvent, waitFor } from '@testing-library/react'
import { describe, it, expect, vi } from 'vitest'
import { TimelineProvider, useTimeline } from './TimelineContext'
import { supabase } from '../lib/supabaseClient'

vi.mock('../lib/supabaseClient', () => ({
  supabase: { from: vi.fn() },
}))

function TestConsumer() {
  const { entries, addEntry } = useTimeline()
  return (
    <div>
      <div data-testid="count">{entries.length}</div>
      <button
        onClick={() =>
          addEntry({
            date: '2024-05-01',
            title: 'Test entry',
            description: '',
            media: [],
            milestoneType: 'general',
            visibility: 'public',
            sharedWith: [],
          })
        }
      >
        add
      </button>
    </div>
  )
}

function mockSelectChain(resolvedRows) {
  const order = vi.fn().mockResolvedValue({ data: resolvedRows, error: null })
  const eq = vi.fn(() => ({ order }))
  const select = vi.fn(() => ({ eq }))
  return { select, eq, order }
}

describe('TimelineContext', () => {
  it('loads entries for the given ownerId on mount', async () => {
    const chain = mockSelectChain([{ id: '1', title: 'Existing', date: '2020-01-01' }])
    supabase.from.mockReturnValue({ select: chain.select })

    render(
      <TimelineProvider ownerId="owner-1">
        <TestConsumer />
      </TimelineProvider>
    )

    await waitFor(() => expect(screen.getByTestId('count').textContent).toBe('1'))
    expect(supabase.from).toHaveBeenCalledWith('entries')
    expect(chain.eq).toHaveBeenCalledWith('owner_id', 'owner-1')
  })

  it('addEntry inserts a row scoped to ownerId and refetches', async () => {
    const chain = mockSelectChain([])
    const insert = vi.fn().mockResolvedValue({ error: null })
    supabase.from.mockReturnValue({ select: chain.select, insert })

    render(
      <TimelineProvider ownerId="owner-1">
        <TestConsumer />
      </TimelineProvider>
    )

    await waitFor(() => expect(screen.getByTestId('count').textContent).toBe('0'))
    fireEvent.click(screen.getByText('add'))

    await waitFor(() => {
      expect(insert).toHaveBeenCalledWith(
        expect.objectContaining({ owner_id: 'owner-1', title: 'Test entry' })
      )
    })
  })
})
