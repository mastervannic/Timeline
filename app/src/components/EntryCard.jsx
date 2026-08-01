const VISIBILITY_LABELS = {
  private: 'Private',
  shared: 'Shared',
  public: 'Public',
}

export default function EntryCard({ entry, viewerMode, onSelect }) {
  return (
    <button
      onClick={() => onSelect(entry)}
      className="w-full text-left p-4 rounded-lg border border-gray-200 bg-white hover:shadow-md transition-shadow"
    >
      <div className="flex items-center justify-between">
        <h3 data-testid="entry-title" className="font-medium">
          {entry.title}
        </h3>
        {viewerMode === 'me' && (
          <span className="text-xs px-2 py-0.5 rounded bg-gray-100 text-gray-600">
            {VISIBILITY_LABELS[entry.visibility]}
          </span>
        )}
      </div>
      <p className="text-sm text-gray-500">{entry.date}</p>
    </button>
  )
}
