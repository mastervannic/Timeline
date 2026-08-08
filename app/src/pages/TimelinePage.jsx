import { useState, useEffect } from 'react'
import { useParams } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import { TimelineProvider, useTimeline } from '../context/TimelineContext'
import { listContacts } from '../lib/contactsApi'
import Header from '../components/Header'
import TimelineView from '../components/TimelineView'
import EntryDetail from '../components/EntryDetail'
import AddEntryForm from '../components/AddEntryForm'
import ContactsPanel from '../components/ContactsPanel'

// NOTE: resolving a `/u/:username` param to a profile id requires a
// profiles lookup by username. For this task, `/u/:username` is wired
// up but the lookup itself (username -> id) is left as a follow-up if
// not already covered — check app/src/lib/contactsApi.js's
// searchUsersByUsername or add a small getProfileByUsername helper if
// needed when implementing this task. (Task 11 adds this.)

function TimelineShell({ ownerId, isOwnTimeline, contacts }) {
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
      <TimelineView onSelectEntry={setSelectedEntry} isOwnTimeline={isOwnTimeline} />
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

export default function TimelinePage() {
  const { session } = useAuth()
  const { username } = useParams()
  const isOwnTimeline = !username

  // Own timeline: ownerId is the logged-in user. Someone else's
  // timeline: resolve `username` to a profile id first (implementer:
  // add this lookup — see note above; Task 11 adds it).
  const ownerId = session.user.id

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

  return (
    <TimelineProvider ownerId={ownerId}>
      <TimelineShell ownerId={ownerId} isOwnTimeline={isOwnTimeline} contacts={acceptedContacts} />
    </TimelineProvider>
  )
}
