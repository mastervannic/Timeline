import { useCloseOnEscape } from '../lib/useCloseOnEscape'
import { VISIBILITY_LABELS } from '../lib/visibilityLabels'

export default function EntryDetail({ entry, viewerMode, onClose }) {
  useCloseOnEscape(onClose)

  const handleBackdropClick = (event) => {
    if (event.target === event.currentTarget) onClose()
  }

  return (
    <div
      className="fixed inset-0 bg-black/40 flex items-center justify-center p-4"
      onClick={handleBackdropClick}
    >
      <div className="bg-white rounded-lg max-w-lg w-full p-6">
        <div className="flex justify-between items-start">
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-lg font-semibold">{entry.title}</h2>
              {viewerMode === 'me' && (
                <span className="text-xs px-2 py-0.5 rounded bg-gray-100 text-gray-600">
                  {VISIBILITY_LABELS[entry.visibility]}
                </span>
              )}
            </div>
            <p className="text-sm text-gray-500">{entry.date}</p>
          </div>
          <button onClick={onClose} className="text-gray-400 hover:text-gray-600">
            Close
          </button>
        </div>
        <p className="mt-4 text-gray-700">{entry.description}</p>
      </div>
    </div>
  )
}
