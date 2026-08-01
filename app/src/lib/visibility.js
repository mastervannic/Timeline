export const VIEWER_MODES = {
  ME: 'me',
  FRIEND: 'friend',
  PUBLIC: 'public',
}

/**
 * Filters a list of timeline entries down to what a given viewer is allowed
 * to see, then returns them sorted chronologically (ascending by date).
 *
 * Visibility contract:
 * - ME mode sees every entry, regardless of its `visibility` value.
 * - PUBLIC mode sees only entries whose `visibility` is exactly 'public'.
 * - FRIEND mode sees public entries plus 'shared' entries where `sharedWith`
 *   includes the viewing friend's id.
 * - Any entry whose `visibility` is missing/unrecognized, or a 'shared'
 *   entry with a missing/malformed `sharedWith`, is treated as NOT visible
 *   (fail closed) for PUBLIC and FRIEND modes. Do not change this default
 *   to fail open — visibility bugs here leak private data.
 */
export function getVisibleEntries(entries, viewerMode, friendId) {
  const filtered = entries.filter((entry) => {
    if (viewerMode === VIEWER_MODES.ME) return true
    if (entry.visibility === 'public') return true
    if (viewerMode === VIEWER_MODES.FRIEND && entry.visibility === 'shared') {
      return (entry.sharedWith ?? []).includes(friendId)
    }
    return false
  })

  return filtered.sort((a, b) => a.date.localeCompare(b.date))
}
