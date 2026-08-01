import { VIEWER_MODES } from '../lib/visibility'
import { VISIBILITY_LABELS } from '../lib/visibilityLabels'

export default function VisibilityBadge({ visibility, viewerMode }) {
  if (viewerMode !== VIEWER_MODES.ME) return null

  return (
    <span className="text-xs px-2 py-0.5 rounded bg-gray-100 text-gray-600">
      {VISIBILITY_LABELS[visibility]}
    </span>
  )
}
