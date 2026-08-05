import VisibilityBadge from './VisibilityBadge'

export default function EntryCard({ entry, isOwnTimeline, onSelect }) {
  const thumbnail = entry.media?.[0]

  return (
    <button
      onClick={() => onSelect(entry)}
      className="w-full text-left p-4 rounded-lg border border-border bg-surface hover:border-border-strong hover:shadow-sm transition-colors flex gap-3 items-center"
    >
      {thumbnail && (
        <img src={thumbnail.url} alt={entry.title} className="w-11 h-11 rounded-lg object-cover shrink-0" />
      )}
      <div className="flex-1 min-w-0">
        <div className="flex items-center justify-between gap-2">
          <h3 data-testid="entry-title" className="font-semibold text-text">
            {entry.title}
          </h3>
          <VisibilityBadge visibility={entry.visibility} isOwnTimeline={isOwnTimeline} />
        </div>
        <p className="text-xs text-text-secondary tabular-nums">{entry.date}</p>
      </div>
    </button>
  )
}
