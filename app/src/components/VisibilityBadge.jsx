import { VISIBILITY_LABELS } from '../lib/visibilityLabels'

export default function VisibilityBadge({ visibility, isOwnTimeline }) {
  if (!isOwnTimeline) return null

  return (
    <span className="text-xs px-2 py-0.5 rounded-full bg-accent-tint text-accent font-semibold">
      {VISIBILITY_LABELS[visibility]}
    </span>
  )
}
