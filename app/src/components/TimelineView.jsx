import { useTimeline } from '../context/TimelineContext'
import EntryCard from './EntryCard'

function formatBirthdate(birthdate) {
  return new Date(`${birthdate}T00:00:00`).toLocaleDateString(undefined, {
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  })
}

function BornMarker({ birthdate }) {
  return (
    <div>
      <div className="text-xs font-bold text-text-tertiary mt-4 mb-2 relative">{birthdate.slice(0, 4)}</div>
      <div className="relative flex items-center">
        <span className="absolute -left-7 w-2.5 h-2.5 rounded-full bg-accent ring-2 ring-bg" aria-hidden="true" />
        <div data-testid="born-marker" className="flex-1 bg-surface border border-border rounded-lg px-3 py-2">
          <p className="text-sm font-semibold text-text">Born {formatBirthdate(birthdate)}</p>
        </div>
      </div>
    </div>
  )
}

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
export default function TimelineView({ onSelectEntry, isOwnTimeline, onAddEntry, birthdate }) {
  const { entries } = useTimeline()
  const sortedEntries = [...entries].sort((a, b) => a.date.localeCompare(b.date))

  // Seeded with the birth year so a real entry from that same year doesn't
  // trigger a second, redundant year header right under the Born marker's own.
  let lastYear = birthdate ? birthdate.slice(0, 4) : null

  if (sortedEntries.length === 0) {
    return (
      <div className="max-w-2xl mx-auto p-4">
        {birthdate && (
          <div className="relative pl-7 mb-4">
            <BornMarker birthdate={birthdate} />
          </div>
        )}
        <div className="text-center py-16">
          {isOwnTimeline ? (
            <>
              <h2 className="text-lg font-semibold text-text mb-1">Your timeline starts here</h2>
              <p className="text-sm text-text-secondary mb-4">
                Add a memory from today, or go back and fill in something from years ago.
              </p>
              <button
                onClick={onAddEntry}
                className="px-3 py-1 rounded bg-accent hover:bg-accent-hover text-accent-contrast text-sm font-semibold"
              >
                + Add your first entry
              </button>
            </>
          ) : (
            <p className="text-sm text-text-secondary">No entries to show.</p>
          )}
        </div>
      </div>
    )
  }

  return (
    <div className="max-w-2xl mx-auto p-4">
      <div className="relative pl-7 flex flex-col gap-3">
        <div className="absolute top-1.5 bottom-1.5 left-1 w-0.5 bg-border" aria-hidden="true" />
        {birthdate && <BornMarker birthdate={birthdate} />}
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
