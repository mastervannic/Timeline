import { useState, useEffect } from 'react'
import { useParams } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import { TimelineProvider, useTimeline } from '../context/TimelineContext'
import { listContacts, getProfileByUsername } from '../lib/contactsApi'
import Header from '../components/Header'
import TimelineView from '../components/TimelineView'
import EntryDetail from '../components/EntryDetail'
import AddEntryForm from '../components/AddEntryForm'
import ContactsPanel from '../components/ContactsPanel'

function TimelineShell({ ownerId, isOwnTimeline, contacts, birthdate }) {
  const { addEntry } = useTimeline()
  const [selectedEntry, setSelectedEntry] = useState(null)
  const [showAddForm, setShowAddForm] = useState(false)
  const [showContacts, setShowContacts] = useState(false)
  const [addEntryError, setAddEntryError] = useState(null)

  return (
    <div className="min-h-screen bg-bg">
      {isOwnTimeline && (
        <Header onAddEntry={() => setShowAddForm(true)} onOpenContacts={() => setShowContacts(true)} />
      )}
      <TimelineView
        onSelectEntry={setSelectedEntry}
        isOwnTimeline={isOwnTimeline}
        onAddEntry={() => setShowAddForm(true)}
        birthdate={birthdate}
      />
      {isOwnTimeline && (
        <ContactsPanel currentUserId={ownerId} isOpen={showContacts} onClose={() => setShowContacts(false)} />
      )}
      {selectedEntry && (
        <EntryDetail
          entry={selectedEntry}
          isOwnTimeline={isOwnTimeline}
          onClose={() => setSelectedEntry(null)}
        />
      )}
      {showAddForm && (
        <AddEntryForm
          contacts={contacts}
          minDate={birthdate}
          onSubmit={async (entry) => {
            const { error } = await addEntry(entry)
            if (error) {
              // Keep the form open and surface the failure rather than
              // silently closing as if it succeeded (flagged in an earlier
              // task's code review — a failed save must not look like a
              // successful one, especially for a privacy-sensitive app).
              setAddEntryError(error.message ?? 'Failed to save entry. Please try again.')
            } else {
              setAddEntryError(null)
              setShowAddForm(false)
            }
          }}
          onCancel={() => {
            setAddEntryError(null)
            setShowAddForm(false)
          }}
          submitError={addEntryError}
        />
      )}
    </div>
  )
}

// Keyed by :username in the wrapper below so React fully remounts this
// component (discarding all state) on navigation between profiles, e.g.
// /u/bob -> /u/carol. React Router does NOT remount on a param change to
// the same route element, so without the key, a stale ownerId/profile
// could theoretically render for one frame before the new lookup's effect
// commits — a full remount closes that off structurally rather than
// relying on manually resetting each piece of state in the right order.
function TimelinePageForRoute() {
  const { session, profile: authProfile } = useAuth()
  const { username } = useParams()
  const isOwnTimeline = !username

  // Own timeline: ownerId resolves synchronously to the logged-in user.
  // Someone else's timeline: resolve `username` to a profile id via a
  // lookup, with loading/not-found states while that resolves.
  const [ownerId, setOwnerId] = useState(isOwnTimeline ? session.user.id : null)
  const [profileLoading, setProfileLoading] = useState(!isOwnTimeline)
  const [profileNotFound, setProfileNotFound] = useState(false)
  const [viewedBirthdate, setViewedBirthdate] = useState(isOwnTimeline ? (authProfile?.birthdate ?? null) : null)

  useEffect(() => {
    if (isOwnTimeline) setViewedBirthdate(authProfile?.birthdate ?? null)
  }, [isOwnTimeline, authProfile])

  useEffect(() => {
    if (isOwnTimeline) {
      setOwnerId(session.user.id)
      setProfileLoading(false)
      setProfileNotFound(false)
      return
    }
    setProfileLoading(true)
    setProfileNotFound(false)
    getProfileByUsername(username)
      .then((profile) => {
        setOwnerId(profile.id)
        setViewedBirthdate(profile.birthdate ?? null)
        setProfileLoading(false)
      })
      .catch(() => {
        setProfileNotFound(true)
        setProfileLoading(false)
      })
  }, [isOwnTimeline, username, session.user.id])

  const [acceptedContacts, setAcceptedContacts] = useState([])

  useEffect(() => {
    if (!isOwnTimeline) return
    listContacts(session.user.id).then((rows) => {
      const accepted = rows
        .filter((c) => c.status === 'accepted')
        .map((c) => {
          const isRequester = c.requester_id === session.user.id
          const other = isRequester ? c.addressee : c.requester
          const otherId = isRequester ? c.addressee_id : c.requester_id
          return { id: otherId, username: other.username }
        })
      setAcceptedContacts(accepted)
    })
  }, [isOwnTimeline, session.user.id])

  if (profileLoading) {
    return <div className="p-8 text-center text-text-secondary">Loading...</div>
  }
  if (profileNotFound) {
    return <div className="p-8 text-center text-text-secondary">User not found.</div>
  }

  return (
    <TimelineProvider ownerId={ownerId}>
      <TimelineShell ownerId={ownerId} isOwnTimeline={isOwnTimeline} contacts={acceptedContacts} birthdate={viewedBirthdate} />
    </TimelineProvider>
  )
}

export default function TimelinePage() {
  const { username } = useParams()
  return <TimelinePageForRoute key={username ?? 'own'} />
}
