import { useState } from 'react'
import { useCloseOnEscape } from '../lib/useCloseOnEscape'

export default function AddEntryForm({ onSubmit, onCancel, contacts, submitError, minDate }) {
  const [date, setDate] = useState('')
  const [title, setTitle] = useState('')
  const [description, setDescription] = useState('')
  const [milestoneType, setMilestoneType] = useState('general')
  const [visibility, setVisibility] = useState('private')
  const [sharedWith, setSharedWith] = useState([])
  const [imageUrl, setImageUrl] = useState('')
  const [showDetails, setShowDetails] = useState(false)

  useCloseOnEscape(onCancel)

  const handleBackdropClick = (event) => {
    if (event.target === event.currentTarget) onCancel()
  }

  const handleSubmit = (e) => {
    e.preventDefault()
    onSubmit({
      id: crypto.randomUUID(),
      date,
      title,
      description,
      media: imageUrl.trim() ? [{ type: 'image', url: imageUrl.trim() }] : [],
      milestoneType,
      visibility,
      sharedWith: visibility === 'shared' ? sharedWith : [],
      source: 'manual',
      createdAt: new Date().toISOString(),
    })
  }

  return (
    <div
      className="fixed inset-0 bg-black/40 flex items-center justify-center p-4"
      onClick={handleBackdropClick}
    >
      <form onSubmit={handleSubmit} className="bg-surface rounded-lg max-w-lg w-full p-6 flex flex-col gap-3">
        <h2 className="text-lg font-semibold text-text">Add entry</h2>
        {submitError && <p role="alert" className="text-sm text-danger">{submitError}</p>}

        <div className="flex gap-2">
          <input
            type="text"
            aria-label="Title"
            placeholder="What happened?"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            required
            className="flex-[2] border border-border-strong rounded px-2 py-1 bg-surface text-text"
          />
          <input
            type="date"
            aria-label="Date"
            value={date}
            onChange={(e) => setDate(e.target.value)}
            min={minDate || undefined}
            required
            className="flex-1 border border-border-strong rounded px-2 py-1 bg-surface text-text"
          />
        </div>

        {!showDetails && (
          <button
            type="button"
            onClick={() => setShowDetails(true)}
            aria-expanded="false"
            className="text-left text-sm text-accent font-semibold"
          >
            + Add details (photo, description, visibility, sharing)
          </button>
        )}

        {showDetails && (
          <>
            <label className="flex flex-col text-sm text-text-secondary font-medium">
              Description
              <textarea value={description} onChange={(e) => setDescription(e.target.value)}
                className="mt-1 border border-border-strong rounded px-2 py-1 bg-surface text-text" />
            </label>

            <label className="flex flex-col text-sm text-text-secondary font-medium">
              Image URL
              <input type="text" value={imageUrl} onChange={(e) => setImageUrl(e.target.value)}
                placeholder="https://..."
                className="mt-1 border border-border-strong rounded px-2 py-1 bg-surface text-text" />
            </label>

            <label className="flex flex-col text-sm text-text-secondary font-medium">
              Milestone type
              <select value={milestoneType} onChange={(e) => setMilestoneType(e.target.value)}
                className="mt-1 border border-border-strong rounded px-2 py-1 bg-surface text-text">
                <option value="general">General</option>
                <option value="milestone">Milestone</option>
                <option value="photo">Photo</option>
              </select>
            </label>

            <label className="flex flex-col text-sm text-text-secondary font-medium">
              Visibility
              <select value={visibility} onChange={(e) => setVisibility(e.target.value)}
                className="mt-1 border border-border-strong rounded px-2 py-1 bg-surface text-text">
                <option value="private">Private</option>
                <option value="shared">Shared</option>
                <option value="public">Public</option>
              </select>
            </label>

            {visibility === 'shared' && (
              <label className="flex flex-col text-sm text-text-secondary font-medium">
                Share with
                <select multiple value={sharedWith}
                  onChange={(e) => setSharedWith(Array.from(e.target.selectedOptions, (o) => o.value))}
                  className="mt-1 border border-border-strong rounded px-2 py-1 bg-surface text-text">
                  {contacts.map((c) => (
                    <option key={c.id} value={c.id}>{c.username}</option>
                  ))}
                </select>
              </label>
            )}
          </>
        )}

        <div className="flex justify-end gap-2 mt-2">
          <button type="button" onClick={onCancel} className="px-3 py-1 rounded border border-border-strong text-text">
            Cancel
          </button>
          <button type="submit" className="px-3 py-1 rounded bg-accent hover:bg-accent-hover text-accent-contrast font-semibold">
            Save
          </button>
        </div>
      </form>
    </div>
  )
}
