import { useState } from 'react'
import { contacts } from '../data/contacts'
import { useCloseOnEscape } from '../lib/useCloseOnEscape'

export default function AddEntryForm({ onSubmit, onCancel }) {
  const [date, setDate] = useState('')
  const [title, setTitle] = useState('')
  const [description, setDescription] = useState('')
  const [milestoneType, setMilestoneType] = useState('general')
  const [visibility, setVisibility] = useState('private')
  const [sharedWith, setSharedWith] = useState([])
  const [imageUrl, setImageUrl] = useState('')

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
      <form onSubmit={handleSubmit} className="bg-white rounded-lg max-w-lg w-full p-6 flex flex-col gap-3">
        <h2 className="text-lg font-semibold">Add entry</h2>

        <label className="flex flex-col text-sm">
          Date
          <input type="date" value={date} onChange={(e) => setDate(e.target.value)} required
            className="border rounded px-2 py-1" />
        </label>

        <label className="flex flex-col text-sm">
          Title
          <input type="text" value={title} onChange={(e) => setTitle(e.target.value)} required
            className="border rounded px-2 py-1" />
        </label>

        <label className="flex flex-col text-sm">
          Description
          <textarea value={description} onChange={(e) => setDescription(e.target.value)}
            className="border rounded px-2 py-1" />
        </label>

        <label className="flex flex-col text-sm">
          Image URL
          <input type="text" value={imageUrl} onChange={(e) => setImageUrl(e.target.value)}
            placeholder="https://..."
            className="border rounded px-2 py-1" />
        </label>

        <label className="flex flex-col text-sm">
          Milestone type
          <select value={milestoneType} onChange={(e) => setMilestoneType(e.target.value)}
            className="border rounded px-2 py-1">
            <option value="general">General</option>
            <option value="milestone">Milestone</option>
            <option value="photo">Photo</option>
          </select>
        </label>

        <label className="flex flex-col text-sm">
          Visibility
          <select value={visibility} onChange={(e) => setVisibility(e.target.value)}
            className="border rounded px-2 py-1">
            <option value="private">Private</option>
            <option value="shared">Shared</option>
            <option value="public">Public</option>
          </select>
        </label>

        {visibility === 'shared' && (
          <label className="flex flex-col text-sm">
            Share with
            <select multiple value={sharedWith}
              onChange={(e) => setSharedWith(Array.from(e.target.selectedOptions, (o) => o.value))}
              className="border rounded px-2 py-1">
              {contacts.map((c) => (
                <option key={c.id} value={c.id}>{c.name}</option>
              ))}
            </select>
          </label>
        )}

        <div className="flex justify-end gap-2 mt-2">
          <button type="button" onClick={onCancel} className="px-3 py-1 rounded bg-gray-100">
            Cancel
          </button>
          <button type="submit" className="px-3 py-1 rounded bg-green-600 text-white">
            Save
          </button>
        </div>
      </form>
    </div>
  )
}
