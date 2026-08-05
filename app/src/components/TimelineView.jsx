import { useTimeline } from '../context/TimelineContext'
import EntryCard from './EntryCard'

export default function TimelineView({ onSelectEntry, isOwnTimeline }) {
  const { entries } = useTimeline()

  let lastYear = null

  return (
    <div className="max-w-2xl mx-auto p-4">
      <div className="relative pl-7 flex flex-col gap-3">
        <div className="absolute top-1.5 bottom-1.5 left-[9px] w-0.5 bg-border" aria-hidden="true" />
        {entries.map((entry) => {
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
