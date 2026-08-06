import { createContext, useContext, useState, useEffect, useCallback } from 'react'
import { supabase } from '../lib/supabaseClient'

const TimelineContext = createContext(null)

export function TimelineProvider({ ownerId, children }) {
  const [entries, setEntries] = useState([])
  const [loading, setLoading] = useState(true)

  const fetchEntries = useCallback(async () => {
    setLoading(true)
    const { data, error } = await supabase
      .from('entries')
      .select('*')
      .eq('owner_id', ownerId)
      .order('date', { ascending: true })

    if (!error) setEntries(data ?? [])
    setLoading(false)
  }, [ownerId])

  useEffect(() => {
    fetchEntries()
  }, [fetchEntries])

  const addEntry = async (entry) => {
    const { error } = await supabase.from('entries').insert({
      owner_id: ownerId,
      date: entry.date,
      title: entry.title,
      description: entry.description,
      media: entry.media,
      milestone_type: entry.milestoneType,
      visibility: entry.visibility,
      shared_with: entry.sharedWith,
      source: entry.source ?? 'manual',
    })
    if (!error) await fetchEntries()
    return { error }
  }

  return (
    <TimelineContext.Provider value={{ entries, loading, addEntry }}>
      {children}
    </TimelineContext.Provider>
  )
}

export function useTimeline() {
  const ctx = useContext(TimelineContext)
  if (!ctx) throw new Error('useTimeline must be used within a TimelineProvider')
  return ctx
}
