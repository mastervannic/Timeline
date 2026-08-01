import { useTimeline } from '../context/TimelineContext'
import EntryCard from './EntryCard'

export default function TimelineView({ onSelectEntry }) {
  const { visibleEntries, viewerMode } = useTimeline()

  let lastYear = null

  return (
    <div className="max-w-2xl mx-auto p-4 flex flex-col gap-3">
      {visibleEntries.map((entry) => {
        const year = entry.date.slice(0, 4)
        const showYearMarker = year !== lastYear
        lastYear = year

        return (
          <div key={entry.id}>
            {showYearMarker && (
              <div className="text-sm font-semibold text-gray-400 mt-4 mb-2">{year}</div>
            )}
            <EntryCard entry={entry} viewerMode={viewerMode} onSelect={onSelectEntry} />
          </div>
        )
      })}
    </div>
  )
}
