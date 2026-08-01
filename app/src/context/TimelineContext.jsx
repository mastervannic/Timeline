import { createContext, useContext, useReducer, useState, useMemo, useEffect } from 'react'
import { entriesReducer, ADD_ENTRY } from '../lib/entriesReducer'
import { getVisibleEntries, VIEWER_MODES } from '../lib/visibility'
import { seedEntries } from '../data/seedEntries'
import { MOCK_FRIEND_ID } from '../data/contacts'

const STORAGE_KEY = 'timeline-entries'

const TimelineContext = createContext(null)

function loadInitialEntries() {
  const stored = localStorage.getItem(STORAGE_KEY)
  if (stored) {
    try {
      return JSON.parse(stored)
    } catch {
      return seedEntries
    }
  }
  return seedEntries
}

export function TimelineProvider({ children }) {
  const [entries, dispatch] = useReducer(entriesReducer, null, loadInitialEntries)
  const [viewerMode, setViewerMode] = useState(VIEWER_MODES.ME)

  useEffect(() => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(entries))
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
