import VisibilityBadge from './VisibilityBadge'

export default function EntryCard({ entry, viewerMode, onSelect }) {
  const thumbnail = entry.media?.[0]

  return (
    <button
      onClick={() => onSelect(entry)}
      className="w-full text-left p-4 rounded-lg border border-gray-200 bg-white hover:shadow-md transition-shadow flex gap-3 items-center"
    >
      {thumbnail && (
        <img
          src={thumbnail.url}
          alt={entry.title}
          className="w-12 h-12 rounded object-cover shrink-0"
        />
      )}
      <div className="flex-1 min-w-0">
        <div className="flex items-center justify-between">
          <h3 data-testid="entry-title" className="font-medium">
            {entry.title}
          </h3>
          <VisibilityBadge visibility={entry.visibility} viewerMode={viewerMode} />
        </div>
        <p className="text-sm text-gray-500">{entry.date}</p>
      </div>
    </button>
  )
}
