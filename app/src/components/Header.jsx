import { logOut } from '../lib/auth'

export default function Header({ onAddEntry, onOpenContacts }) {
  return (
    <header className="flex items-center justify-between p-4 border-b border-border bg-surface">
      <h1 className="text-xl font-bold text-text">Timeline</h1>
      <div className="flex items-center gap-2">
        <button
          onClick={onOpenContacts}
          className="px-3 py-1 rounded text-sm border border-border-strong text-text"
        >
          Contacts
        </button>
        <button
          onClick={onAddEntry}
          className="px-3 py-1 rounded bg-accent hover:bg-accent-hover text-accent-contrast text-sm font-semibold"
        >
          + Add entry
        </button>
        <button
          onClick={() => logOut()}
          className="px-3 py-1 rounded text-sm text-text-secondary hover:text-text"
        >
          Log out
        </button>
      </div>
    </header>
  )
}
