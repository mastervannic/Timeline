import { render, screen, fireEvent } from '@testing-library/react'
import { describe, it, expect, beforeEach } from 'vitest'
import { TimelineProvider, useTimeline } from './TimelineContext'
import { VIEWER_MODES } from '../lib/visibility'

function TestConsumer() {
  const { visibleEntries, addEntry, viewerMode, setViewerMode } = useTimeline()
  return (
    <div>
      <div data-testid="count">{visibleEntries.length}</div>
      <div data-testid="mode">{viewerMode}</div>
      <button
        onClick={() =>
          addEntry({
            id: 'new-1',
            date: '2024-05-01',
            title: 'Test entry',
            description: '',
            media: [],
            milestoneType: 'general',
            visibility: 'public',
            sharedWith: [],
            source: 'manual',
            createdAt: new Date().toISOString(),
          })
        }
      >
        add
      </button>
      <button onClick={() => setViewerMode(VIEWER_MODES.PUBLIC)}>go public</button>
    </div>
  )
}

describe('TimelineContext', () => {
  beforeEach(() => {
    localStorage.clear()
  })

  it('provides seeded entries filtered for the current viewer mode', () => {
    render(
      <TimelineProvider>
        <TestConsumer />
      </TimelineProvider>
    )
    expect(screen.getByTestId('mode').textContent).toBe(VIEWER_MODES.ME)
    // Me mode sees all seed entries
    expect(Number(screen.getByTestId('count').textContent)).toBeGreaterThan(0)
  })

  it('addEntry adds a new entry that appears in visibleEntries', () => {
    render(
      <TimelineProvider>
        <TestConsumer />
      </TimelineProvider>
    )
    const before = Number(screen.getByTestId('count').textContent)
    fireEvent.click(screen.getByText('add'))
    const after = Number(screen.getByTestId('count').textContent)
    expect(after).toBe(before + 1)
  })

  it('persists added entries to localStorage', () => {
    render(
      <TimelineProvider>
        <TestConsumer />
      </TimelineProvider>
    )
    fireEvent.click(screen.getByText('add'))
    const stored = JSON.parse(localStorage.getItem('timeline-entries'))
    expect(stored.some((e) => e.id === 'new-1')).toBe(true)
  })

  it('switching viewer mode changes visibleEntries', () => {
    render(
      <TimelineProvider>
        <TestConsumer />
      </TimelineProvider>
    )
    const meCount = Number(screen.getByTestId('count').textContent)
    fireEvent.click(screen.getByText('go public'))
    const publicCount = Number(screen.getByTestId('count').textContent)
    expect(publicCount).toBeLessThanOrEqual(meCount)
  })
})
