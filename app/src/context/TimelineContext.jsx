import { createContext, useContext, useReducer, useState, useMemo, useEffect } from 'react'
import { entriesReducer, ADD_ENTRY } from '../lib/entriesReducer'
import { getVisibleEntries, VIEWER_MODES } from '../lib/visibility'
import { seedEntries } from '../data/seedEntries'
import { MOCK_FRIEND_ID } from '../data/contacts'

const STORAGE_KEY = 'timeline-entries'

// Contract: `entries` is always an array of full entry objects (see seedEntries.js
// for the shape). addEntry only appends — there's no edit/delete yet. viewerMode
// defaults to ME. Malformed or missing localStorage data falls back to seedEntries
// rather than crashing.
const TimelineContext = createContext(null)

function loadInitialEntries() {
  try {
    const stored = localStorage.getItem(STORAGE_KEY)
    if (!stored) return seedEntries
    const parsed = JSON.parse(stored)
    return Array.isArray(parsed) ? parsed : seedEntries
  } catch {
    return seedEntries
  }
}

export function TimelineProvider({ children }) {
  const [entries, dispatch] = useReducer(entriesReducer, null, loadInitialEntries)
  const [viewerMode, setViewerMode] = useState(VIEWER_MODES.ME)

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(entries))
    } catch {
      // Storage full or unavailable — in-memory state still works for this session.
    }
  }, [entries])

  const addEntry = (entry) => dispatch({ type: ADD_ENTRY, payload: entry })

  const visibleEntries = useMemo(
    () => getVisibleEntries(entries, viewerMode, MOCK_FRIEND_ID),
    [entries, viewerMode]
  )

  const value = { entries, visibleEntries, addEntry, viewerMode, setViewerMode }

  return <TimelineContext.Provider value={value}>{children}</TimelineContext.Provider>
}

export function useTimeline() {
  const ctx = useContext(TimelineContext)
  if (!ctx) throw new Error('useTimeline must be used within a TimelineProvider')
  return ctx
}
