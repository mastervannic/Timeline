import { useTimeline } from '../context/TimelineContext'
import { VIEWER_MODES } from '../lib/visibility'

const MODE_LABELS = {
  [VIEWER_MODES.ME]: 'Me',
  [VIEWER_MODES.FRIEND]: 'Friend',
  [VIEWER_MODES.PUBLIC]: 'Public',
}

// TEMPORARY: TimelineView no longer filters WHICH entries render based on
// viewerMode (see the note in TimelineView.jsx) — every entry, including
// private ones, renders regardless of the mode selected here. Switching
// away from "Me" still has a visible effect via App.jsx's isOwnTimeline
// derivation: it hides each entry's VisibilityBadge, so "Friend"/"Public"
// mode shows all entries with no privacy indicator at all, which is more
// confusing than either fully-inert or fully-correct. Task 9 removes this
// switcher entirely and replaces it with a real "Contacts" button; this is
// left as-is until then rather than half-fixed here.
export default function Header({ onAddEntry }) {
  const { viewerMode, setViewerMode } = useTimeline()

  return (
    <header className="flex items-center justify-between p-4 border-b border-gray-200">
      <h1 className="text-xl font-semibold">Timeline</h1>
      <div className="flex items-center gap-2">
        <span className="text-sm text-gray-500 mr-1">View as:</span>
        {Object.values(VIEWER_MODES).map((mode) => (
          <button
            key={mode}
            onClick={() => setViewerMode(mode)}
            aria-pressed={viewerMode === mode}
            className={
              'px-3 py-1 rounded text-sm ' +
              (viewerMode === mode
                ? 'bg-blue-600 text-white'
                : 'bg-gray-100 text-gray-700')
            }
          >
            {MODE_LABELS[mode]}
          </button>
        ))}
        <button
          onClick={onAddEntry}
          className="ml-4 px-3 py-1 rounded bg-green-600 text-white text-sm"
        >
          + Add entry
        </button>
      </div>
    </header>
  )
}
