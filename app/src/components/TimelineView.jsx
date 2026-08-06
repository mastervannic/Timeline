import { useTimeline } from '../context/TimelineContext'
import EntryCard from './EntryCard'

// `entries` comes from TimelineContext's Supabase query
// (`.eq('owner_id', ownerId).order('date', ...)`), so visibility filtering
// is now enforced server-side by Postgres Row Level Security rather than
// client-side here: viewing your own timeline (RLS lets the owner see all
// of their own rows) returns every entry regardless of `visibility`, which
// is correct — you should see your own private entries. Viewing someone
// else's timeline relies on RLS to only return rows they're allowed to
// see. The query already orders by date, so the sort below is redundant in
// production; it's kept as a cheap defensive fallback in case entries ever
// arrive unsorted (e.g. after a local mutation).
export default function TimelineView({ onSelectEntry, isOwnTimeline }) {
  const { entries } = useTimeline()
  const sortedEntries = [...entries].sort((a, b) => a.date.localeCompare(b.date))

  let lastYear = null

  return (
    <div className="max-w-2xl mx-auto p-4">
      <div className="relative pl-7 flex flex-col gap-3">
        <div className="absolute top-1.5 bottom-1.5 left-1 w-0.5 bg-border" aria-hidden="true" />
        {sortedEntries.map((entry) => {
          const year = entry.date.slice(0, 4)
          const showYearMarker = year !== lastYear
          lastYear = year

          return (
            <div key={entry.id}>
              {showYearMarker && (
                <div className="text-xs font-bold text-text-tertiary mt-4 mb-2 relative">{year}</div>
              )}
              <div className="relative flex items-center">
                <span className="absolute -left-7 w-2.5 h-2.5 rounded-full bg-accent ring-2 ring-bg" aria-hidden="true" />
                <EntryCard entry={entry} isOwnTimeline={isOwnTimeline} onSelect={onSelectEntry} />
              </div>
            </div>
          )
        })}
      </div>
    </div>
  )
}
