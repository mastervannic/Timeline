import { useState } from 'react'
import { TimelineProvider, useTimeline } from './context/TimelineContext'
import Header from './components/Header'
import TimelineView from './components/TimelineView'
import EntryDetail from './components/EntryDetail'
import AddEntryForm from './components/AddEntryForm'

function AppShell() {
  const { addEntry, viewerMode } = useTimeline()
  const [selectedEntry, setSelectedEntry] = useState(null)
  const [showAddForm, setShowAddForm] = useState(false)

  return (
    <div className="min-h-screen bg-gray-50">
      <Header onAddEntry={() => setShowAddForm(true)} />
      <TimelineView onSelectEntry={setSelectedEntry} />
      {selectedEntry && (
        <EntryDetail
          entry={selectedEntry}
          viewerMode={viewerMode}
          onClose={() => setSelectedEntry(null)}
        />
      )}
      {showAddForm && (
        <AddEntryForm
          onSubmit={(entry) => {
            addEntry(entry)
            setShowAddForm(false)
          }}
          onCancel={() => setShowAddForm(false)}
        />
      )}
    </div>
  )
}

export default function App() {
  return (
    <TimelineProvider>
      <AppShell />
    </TimelineProvider>
  )
}
