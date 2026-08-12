import { useState, useEffect } from 'react'
import { Link } from 'react-router-dom'
import { useCloseOnEscape } from '../lib/useCloseOnEscape'
import {
  searchUsersByUsername,
  sendContactRequest,
  listContacts,
  acceptContact,
  declineContact,
} from '../lib/contactsApi'

// The "other party" on a contact row — whichever of requester/addressee isn't me.
function otherParty(contact, currentUserId) {
  return contact.requester_id === currentUserId ? contact.addressee : contact.requester
}

export default function ContactsPanel({ currentUserId, isOpen, onClose }) {
  const [query, setQuery] = useState('')
  const [results, setResults] = useState([])
  const [contacts, setContacts] = useState([])
  const [error, setError] = useState(null)

  useCloseOnEscape(onClose)

  const refreshContacts = () => listContacts(currentUserId).then(setContacts)

  useEffect(() => {
    if (isOpen) refreshContacts()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentUserId, isOpen])

  if (!isOpen) return null

  const handleSearch = async () => {
    const found = await searchUsersByUsername(query)
    // Exclude yourself — searching your own username shouldn't offer a
    // self-contact "Add" button.
    setResults(found.filter((user) => user.id !== currentUserId))
  }

  const handleAdd = async (addresseeId) => {
    const { error } = await sendContactRequest({ requesterId: currentUserId, addresseeId })
    if (error) {
      setError(error.message ?? 'Failed to send contact request. Please try again.')
    } else {
      setError(null)
    }
  }

  const handleAccept = async (contactId) => {
    const { error } = await acceptContact(contactId)
    if (error) {
      setError(error.message ?? 'Failed to accept the request. Please try again.')
    } else {
      setError(null)
      refreshContacts()
    }
  }

  const handleDecline = async (contactId) => {
    const { error } = await declineContact(contactId)
    if (error) {
      setError(error.message ?? 'Failed to decline the request. Please try again.')
    } else {
      setError(null)
      refreshContacts()
    }
  }

  const incoming = contacts.filter((c) => c.addressee_id === currentUserId && c.status === 'pending')
  const accepted = contacts.filter((c) => c.status === 'accepted')

  const handleBackdropClick = (event) => {
    if (event.target === event.currentTarget) onClose()
  }

  return (
    <div className="fixed inset-0 bg-black/25 z-10" onClick={handleBackdropClick}>
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Contacts"
        className="absolute top-0 right-0 bottom-0 w-80 bg-surface shadow-lg flex flex-col"
      >
        <div className="flex items-center justify-between p-4 border-b border-border">
          <span className="font-semibold text-text">Contacts</span>
          <button onClick={onClose} className="text-text-tertiary hover:text-text-secondary text-sm">
            Close
          </button>
        </div>

        <div className="p-4 flex flex-col gap-4 overflow-y-auto">
          {error && <p role="alert" className="text-sm text-danger">{error}</p>}
          <div>
            <div className="flex gap-2">
              <input
                type="text"
                placeholder="Search by username"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                className="flex-1 border border-border-strong rounded px-2 py-1 text-sm bg-surface text-text"
              />
              <button onClick={handleSearch} className="px-2 py-1 text-sm rounded bg-bg border border-border-strong text-text">
                Search
              </button>
            </div>
            {results.map((user) => (
              <div key={user.id} className="flex items-center justify-between mt-2 text-sm">
                <span className="text-text">{user.username}</span>
                <button onClick={() => handleAdd(user.id)} className="text-accent font-semibold">
                  Add
                </button>
              </div>
            ))}
          </div>

          {incoming.length > 0 && (
            <div>
              <h4 className="text-xs font-semibold uppercase tracking-wide text-text-tertiary mb-2">Pending requests</h4>
              {incoming.map((c) => (
                <div key={c.id} className="flex items-center justify-between text-sm py-1">
                  <span className="text-text">{otherParty(c, currentUserId).username}</span>
                  <div className="flex gap-2">
                    <button onClick={() => handleAccept(c.id)} className="px-2 py-1 text-xs rounded bg-success text-accent-contrast font-semibold">
                      Accept
                    </button>
                    <button onClick={() => handleDecline(c.id)} className="px-2 py-1 text-xs rounded border border-border-strong text-danger font-semibold">
                      Decline
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}

          <div>
            <h4 className="text-xs font-semibold uppercase tracking-wide text-text-tertiary mb-2">Contacts</h4>
            {accepted.length === 0 && <p className="text-sm text-text-secondary">No contacts yet.</p>}
            {accepted.map((c) => (
              <Link
                key={c.id}
                to={`/u/${otherParty(c, currentUserId).username}`}
                className="block py-1 text-sm text-accent font-semibold hover:underline"
              >
                {otherParty(c, currentUserId).username}
              </Link>
            ))}
          </div>
        </div>
      </div>
    </div>
  )
}
