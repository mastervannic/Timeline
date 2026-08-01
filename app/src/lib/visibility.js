export const VIEWER_MODES = {
  ME: 'me',
  FRIEND: 'friend',
  PUBLIC: 'public',
}

export function getVisibleEntries(entries, viewerMode, friendId) {
  const filtered = entries.filter((entry) => {
    if (viewerMode === VIEWER_MODES.ME) return true
    if (entry.visibility === 'public') return true
    if (viewerMode === VIEWER_MODES.FRIEND && entry.visibility === 'shared') {
      return entry.sharedWith.includes(friendId)
    }
    return false
  })

  return [...filtered].sort((a, b) => a.date.localeCompare(b.date))
}
