# Timeline UI Prototype Implementation Plan

> **For Claude:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Build a frontend-only, clickable prototype of the Timeline app (scrolling chronological view + add-entry flow + per-viewer visibility simulation) so the core UX can be validated before any backend/auth/import work.

**Architecture:** React + Vite app. A `TimelineContext` (React Context + `useReducer`) owns the list of entries (seeded mock data + anything added in-session, persisted to `localStorage`) and exposes a pure visibility-filtering function keyed off a "viewer mode" (Me / Friend / Public). Components read from context; no external state library, no backend.

**Tech Stack:** React 18, Vite, Tailwind CSS, Vitest + React Testing Library for tests.

---

## Task 1: Scaffold the Vite + React + Tailwind project

**Files:**
- Create: `app/` (new Vite project root, keeps repo root clean alongside `docs/` and `timeline-concept.md`)

**Step 1: Scaffold Vite react template**

Run (from the Timeline repo root):
```bash
npm create vite@latest app -- --template react
```

**Step 2: Install dependencies**

```bash
cd app
npm install
```

**Step 3: Install and configure Tailwind**

```bash
npm install -D tailwindcss @tailwindcss/vite
```

Edit `app/vite.config.js`:
```js
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

export default defineConfig({
  plugins: [react(), tailwindcss()],
})
```

Replace the contents of `app/src/index.css` with:
```css
@import "tailwindcss";
```

**Step 4: Verify dev server runs**

Run: `npm run dev` (from `app/`)
Expected: Vite prints a local URL (e.g. `http://localhost:5173/`); stop the server after confirming (Ctrl+C) — full visual check happens later once there's real UI.

**Step 5: Commit**

```bash
cd ..
git add app
git commit -m "Scaffold Vite + React + Tailwind app"
```

---

## Task 2: Add test infrastructure (Vitest + React Testing Library)

**Files:**
- Modify: `app/package.json`
- Create: `app/vite.config.js` (add test config)
- Create: `app/src/setupTests.js`
- Create: `app/src/App.test.jsx`

**Step 1: Install test dependencies**

```bash
cd app
npm install -D vitest @testing-library/react @testing-library/jest-dom jsdom
```

**Step 2: Add test config to `vite.config.js`**

```js
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

export default defineConfig({
  plugins: [react(), tailwindcss()],
  test: {
    environment: 'jsdom',
    setupFiles: './src/setupTests.js',
    globals: true,
  },
})
```

**Step 3: Create `app/src/setupTests.js`**

```js
import '@testing-library/jest-dom'
```

**Step 4: Add a test script to `package.json`**

In `app/package.json`, add to `"scripts"`:
```json
"test": "vitest run"
```

**Step 5: Write a smoke test**

Create `app/src/App.test.jsx`:
```jsx
import { render, screen } from '@testing-library/react'
import { describe, it, expect } from 'vitest'
import App from './App'

describe('App', () => {
  it('renders without crashing', () => {
    render(<App />)
    expect(document.body).toBeTruthy()
  })
})
```

**Step 6: Run tests to verify infra works**

Run: `npm test` (from `app/`)
Expected: PASS (1 test)

**Step 7: Commit**

```bash
cd ..
git add app
git commit -m "Add Vitest + React Testing Library test infrastructure"
```

---

## Task 3: Entry data model and seed data

**Files:**
- Create: `app/src/data/seedEntries.js`
- Create: `app/src/data/contacts.js`

**Step 1: Define mock contacts (for the "Friend" viewer simulation)**

Create `app/src/data/contacts.js`:
```js
export const CURRENT_USER_ID = 'me'

export const contacts = [
  { id: 'friend-1', name: 'Jordan Ellis' },
  { id: 'friend-2', name: 'Sam Okafor' },
]

// The mock "logged in as a friend" viewer for the viewer-mode switcher.
export const MOCK_FRIEND_ID = 'friend-1'
```

**Step 2: Define seed entries spanning birth to today**

Create `app/src/data/seedEntries.js`:
```js
import { MOCK_FRIEND_ID } from './contacts'

export const seedEntries = [
  {
    id: 'seed-1',
    date: '1994-03-12',
    title: 'Born',
    description: 'The beginning of the timeline.',
    media: [],
    milestoneType: 'milestone',
    visibility: 'public',
    sharedWith: [],
    source: 'manual',
    createdAt: '1994-03-12T00:00:00.000Z',
  },
  {
    id: 'seed-2',
    date: '2005-09-01',
    title: 'First day of school',
    description: 'Started primary school, nervous but excited.',
    media: [],
    milestoneType: 'milestone',
    visibility: 'shared',
    sharedWith: [MOCK_FRIEND_ID],
    source: 'manual',
    createdAt: '2005-09-01T00:00:00.000Z',
  },
  {
    id: 'seed-3',
    date: '2012-06-20',
    title: 'A private diary entry',
    description: 'Something only I should see.',
    media: [],
    milestoneType: 'general',
    visibility: 'private',
    sharedWith: [],
    source: 'manual',
    createdAt: '2012-06-20T00:00:00.000Z',
  },
  {
    id: 'seed-4',
    date: '2018-11-05',
    title: 'Graduated university',
    description: 'Four years of work paid off.',
    media: [],
    milestoneType: 'milestone',
    visibility: 'public',
    sharedWith: [],
    source: 'manual',
    createdAt: '2018-11-05T00:00:00.000Z',
  },
  {
    id: 'seed-5',
    date: '2023-07-14',
    title: 'Adopted a cat',
    description: 'Meet Biscuit.',
    media: [],
    milestoneType: 'photo',
    visibility: 'shared',
    sharedWith: [MOCK_FRIEND_ID],
    source: 'manual',
    createdAt: '2023-07-14T00:00:00.000Z',
  },
]
```

**Step 2: Commit**

```bash
git add app
git commit -m "Add seed entries and mock contacts data"
```

(No test needed — this is static data, not logic.)

---

## Task 4: Visibility filtering logic (TDD)

This is the core differentiator called out in the concept doc — test it thoroughly since it's pure logic with no rendering involved.

**Files:**
- Create: `app/src/lib/visibility.js`
- Test: `app/src/lib/visibility.test.js`

**Step 1: Write the failing tests**

Create `app/src/lib/visibility.test.js`:
```js
import { describe, it, expect } from 'vitest'
import { getVisibleEntries, VIEWER_MODES } from './visibility'

const baseEntry = (overrides) => ({
  id: 'e1',
  date: '2020-01-01',
  title: 't',
  description: 'd',
  media: [],
  milestoneType: 'general',
  visibility: 'private',
  sharedWith: [],
  source: 'manual',
  createdAt: '2020-01-01T00:00:00.000Z',
  ...overrides,
})

describe('getVisibleEntries', () => {
  it('Me mode sees every entry regardless of visibility', () => {
    const entries = [
      baseEntry({ id: '1', visibility: 'private' }),
      baseEntry({ id: '2', visibility: 'shared', sharedWith: ['friend-1'] }),
      baseEntry({ id: '3', visibility: 'public' }),
    ]
    const result = getVisibleEntries(entries, VIEWER_MODES.ME, 'friend-1')
    expect(result).toHaveLength(3)
  })

  it('Public mode only sees public entries', () => {
    const entries = [
      baseEntry({ id: '1', visibility: 'private' }),
      baseEntry({ id: '2', visibility: 'shared', sharedWith: ['friend-1'] }),
      baseEntry({ id: '3', visibility: 'public' }),
    ]
    const result = getVisibleEntries(entries, VIEWER_MODES.PUBLIC, 'friend-1')
    expect(result).toEqual([entries[2]])
  })

  it('Friend mode sees public entries plus shared entries where the friend id is included', () => {
    const entries = [
      baseEntry({ id: '1', visibility: 'private' }),
      baseEntry({ id: '2', visibility: 'shared', sharedWith: ['friend-1'] }),
      baseEntry({ id: '3', visibility: 'shared', sharedWith: ['someone-else'] }),
      baseEntry({ id: '4', visibility: 'public' }),
    ]
    const result = getVisibleEntries(entries, VIEWER_MODES.FRIEND, 'friend-1')
    expect(result.map((e) => e.id)).toEqual(['2', '4'])
  })

  it('returns entries sorted chronologically by date ascending', () => {
    const entries = [
      baseEntry({ id: '1', date: '2020-06-01', visibility: 'public' }),
      baseEntry({ id: '2', date: '1999-01-01', visibility: 'public' }),
      baseEntry({ id: '3', date: '2010-03-15', visibility: 'public' }),
    ]
    const result = getVisibleEntries(entries, VIEWER_MODES.ME, 'friend-1')
    expect(result.map((e) => e.id)).toEqual(['2', '3', '1'])
  })
})
```

**Step 2: Run tests to verify they fail**

Run: `npm test -- visibility` (from `app/`)
Expected: FAIL — `visibility.js` does not exist yet.

**Step 3: Write the minimal implementation**

Create `app/src/lib/visibility.js`:
```js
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
```

**Step 4: Run tests to verify they pass**

Run: `npm test -- visibility`
Expected: PASS (4 tests)

**Step 5: Commit**

```bash
git add app
git commit -m "Add visibility filtering logic with tests"
```

---

## Task 5: Entries reducer (TDD)

**Files:**
- Create: `app/src/lib/entriesReducer.js`
- Test: `app/src/lib/entriesReducer.test.js`

**Step 1: Write the failing tests**

Create `app/src/lib/entriesReducer.test.js`:
```js
import { describe, it, expect } from 'vitest'
import { entriesReducer, ADD_ENTRY } from './entriesReducer'

describe('entriesReducer', () => {
  it('adds a new entry to the list', () => {
    const initial = []
    const newEntry = { id: '1', title: 'New memory', date: '2024-01-01' }
    const result = entriesReducer(initial, { type: ADD_ENTRY, payload: newEntry })
    expect(result).toEqual([newEntry])
  })

  it('does not mutate the original array', () => {
    const initial = [{ id: '1', title: 'Existing' }]
    const newEntry = { id: '2', title: 'New' }
    entriesReducer(initial, { type: ADD_ENTRY, payload: newEntry })
    expect(initial).toHaveLength(1)
  })

  it('returns the same state for an unknown action', () => {
    const initial = [{ id: '1', title: 'Existing' }]
    const result = entriesReducer(initial, { type: 'UNKNOWN' })
    expect(result).toBe(initial)
  })
})
```

**Step 2: Run tests to verify they fail**

Run: `npm test -- entriesReducer`
Expected: FAIL — module does not exist.

**Step 3: Write the minimal implementation**

Create `app/src/lib/entriesReducer.js`:
```js
export const ADD_ENTRY = 'ADD_ENTRY'

export function entriesReducer(state, action) {
  switch (action.type) {
    case ADD_ENTRY:
      return [...state, action.payload]
    default:
      return state
  }
}
```

**Step 4: Run tests to verify they pass**

Run: `npm test -- entriesReducer`
Expected: PASS (3 tests)

**Step 5: Commit**

```bash
git add app
git commit -m "Add entries reducer with tests"
```

---

## Task 6: TimelineContext (state + localStorage persistence)

**Files:**
- Create: `app/src/context/TimelineContext.jsx`
- Test: `app/src/context/TimelineContext.test.jsx`

**Step 1: Write the failing test**

Create `app/src/context/TimelineContext.test.jsx`:
```jsx
import { render, screen, fireEvent } from '@testing-library/react'
import { describe, it, expect, beforeEach } from 'vitest'
import { TimelineProvider, useTimeline } from './TimelineContext'
import { VIEWER_MODES } from '../lib/visibility'

function TestConsumer() {
  const { visibleEntries, addEntry, viewerMode, setViewerMode } = useTimeline()
  return (
    <div>
      <div data-testid="count">{visibleEntries.length}</div>
      <div data-testid="mode">{viewerMode}</div>
      <button
        onClick={() =>
          addEntry({
            id: 'new-1',
            date: '2024-05-01',
            title: 'Test entry',
            description: '',
            media: [],
            milestoneType: 'general',
            visibility: 'public',
            sharedWith: [],
            source: 'manual',
            createdAt: new Date().toISOString(),
          })
        }
      >
        add
      </button>
      <button onClick={() => setViewerMode(VIEWER_MODES.PUBLIC)}>go public</button>
    </div>
  )
}

describe('TimelineContext', () => {
  beforeEach(() => {
    localStorage.clear()
  })

  it('provides seeded entries filtered for the current viewer mode', () => {
    render(
      <TimelineProvider>
        <TestConsumer />
      </TimelineProvider>
    )
    expect(screen.getByTestId('mode').textContent).toBe(VIEWER_MODES.ME)
    // Me mode sees all seed entries
    expect(Number(screen.getByTestId('count').textContent)).toBeGreaterThan(0)
  })

  it('addEntry adds a new entry that appears in visibleEntries', () => {
    render(
      <TimelineProvider>
        <TestConsumer />
      </TimelineProvider>
    )
    const before = Number(screen.getByTestId('count').textContent)
    fireEvent.click(screen.getByText('add'))
    const after = Number(screen.getByTestId('count').textContent)
    expect(after).toBe(before + 1)
  })

  it('persists added entries to localStorage', () => {
    render(
      <TimelineProvider>
        <TestConsumer />
      </TimelineProvider>
    )
    fireEvent.click(screen.getByText('add'))
    const stored = JSON.parse(localStorage.getItem('timeline-entries'))
    expect(stored.some((e) => e.id === 'new-1')).toBe(true)
  })

  it('switching viewer mode changes visibleEntries', () => {
    render(
      <TimelineProvider>
        <TestConsumer />
      </TimelineProvider>
    )
    const meCount = Number(screen.getByTestId('count').textContent)
    fireEvent.click(screen.getByText('go public'))
    const publicCount = Number(screen.getByTestId('count').textContent)
    expect(publicCount).toBeLessThanOrEqual(meCount)
  })
})
```

**Step 2: Run tests to verify they fail**

Run: `npm test -- TimelineContext`
Expected: FAIL — module does not exist.

**Step 3: Write the minimal implementation**

Create `app/src/context/TimelineContext.jsx`:
```jsx
import { createContext, useContext, useReducer, useState, useMemo, useEffect } from 'react'
import { entriesReducer, ADD_ENTRY } from '../lib/entriesReducer'
import { getVisibleEntries, VIEWER_MODES } from '../lib/visibility'
import { seedEntries } from '../data/seedEntries'
import { MOCK_FRIEND_ID } from '../data/contacts'

const STORAGE_KEY = 'timeline-entries'

const TimelineContext = createContext(null)

function loadInitialEntries() {
  const stored = localStorage.getItem(STORAGE_KEY)
  if (stored) {
    try {
      return JSON.parse(stored)
    } catch {
      return seedEntries
    }
  }
  return seedEntries
}

export function TimelineProvider({ children }) {
  const [entries, dispatch] = useReducer(entriesReducer, null, loadInitialEntries)
  const [viewerMode, setViewerMode] = useState(VIEWER_MODES.ME)

  useEffect(() => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(entries))
  }, [entries])

  const addEntry = (entry) => dispatch({ type: ADD_ENTRY, payload: entry })

  const visibleEntries = useMemo(
    () => getVisibleEntries(entries, viewerMode, MOCK_FRIEND_ID),
    [entries, viewerMode]
  )

  const value = { entries, visibleEntries, addEntry, viewerMode, setViewerMode }

  return <TimelineContext.Provider value={value}>{children}</TimelineContext.Provider>
}

export function useTimeline() {
  const ctx = useContext(TimelineContext)
  if (!ctx) throw new Error('useTimeline must be used within a TimelineProvider')
  return ctx
}
```

**Step 4: Run tests to verify they pass**

Run: `npm test -- TimelineContext`
Expected: PASS (4 tests)

**Step 5: Commit**

```bash
git add app
git commit -m "Add TimelineContext with localStorage-backed entries and viewer mode"
```

---

## Task 7: App shell (header, viewer switcher, add-entry button)

**Files:**
- Create: `app/src/components/Header.jsx`
- Test: `app/src/components/Header.test.jsx`
- Modify: `app/src/App.jsx`

**Step 1: Write the failing test**

Create `app/src/components/Header.test.jsx`:
```jsx
import { render, screen, fireEvent } from '@testing-library/react'
import { describe, it, expect } from 'vitest'
import { TimelineProvider } from '../context/TimelineContext'
import Header from './Header'

describe('Header', () => {
  it('renders the app name and viewer mode buttons', () => {
    render(
      <TimelineProvider>
        <Header onAddEntry={() => {}} />
      </TimelineProvider>
    )
    expect(screen.getByText('Timeline')).toBeInTheDocument()
    expect(screen.getByText('Me')).toBeInTheDocument()
    expect(screen.getByText('Friend')).toBeInTheDocument()
    expect(screen.getByText('Public')).toBeInTheDocument()
  })

  it('calls onAddEntry when the add button is clicked', () => {
    let called = false
    render(
      <TimelineProvider>
        <Header onAddEntry={() => { called = true }} />
      </TimelineProvider>
    )
    fireEvent.click(screen.getByText('+ Add entry'))
    expect(called).toBe(true)
  })
})
```

**Step 2: Run test to verify it fails**

Run: `npm test -- Header`
Expected: FAIL — module does not exist.

**Step 3: Write the minimal implementation**

Create `app/src/components/Header.jsx`:
```jsx
import { useTimeline } from '../context/TimelineContext'
import { VIEWER_MODES } from '../lib/visibility'

const MODE_LABELS = {
  [VIEWER_MODES.ME]: 'Me',
  [VIEWER_MODES.FRIEND]: 'Friend',
  [VIEWER_MODES.PUBLIC]: 'Public',
}

export default function Header({ onAddEntry }) {
  const { viewerMode, setViewerMode } = useTimeline()

  return (
    <header className="flex items-center justify-between p-4 border-b border-gray-200">
      <h1 className="text-xl font-semibold">Timeline</h1>
      <div className="flex items-center gap-2">
        <span className="text-sm text-gray-500 mr-1">View as:</span>
        {Object.values(VIEWER_MODES).map((mode) => (
          <button
            key={mode}
            onClick={() => setViewerMode(mode)}
            className={
              'px-3 py-1 rounded text-sm ' +
              (viewerMode === mode
                ? 'bg-blue-600 text-white'
                : 'bg-gray-100 text-gray-700')
            }
          >
            {MODE_LABELS[mode]}
          </button>
        ))}
        <button
          onClick={onAddEntry}
          className="ml-4 px-3 py-1 rounded bg-green-600 text-white text-sm"
        >
          + Add entry
        </button>
      </div>
    </header>
  )
}
```

**Step 4: Run test to verify it passes**

Run: `npm test -- Header`
Expected: PASS (2 tests)

**Step 5: Commit**

```bash
git add app
git commit -m "Add Header component with viewer switcher and add-entry button"
```

---

## Task 8: Timeline view and Entry card

**Files:**
- Create: `app/src/components/EntryCard.jsx`
- Create: `app/src/components/TimelineView.jsx`
- Test: `app/src/components/TimelineView.test.jsx`

**Step 1: Write the failing test**

Create `app/src/components/TimelineView.test.jsx`:
```jsx
import { render, screen } from '@testing-library/react'
import { describe, it, expect } from 'vitest'
import { TimelineProvider } from '../context/TimelineContext'
import TimelineView from './TimelineView'

describe('TimelineView', () => {
  it('renders one entry card per visible entry, in chronological order', () => {
    render(
      <TimelineProvider>
        <TimelineView onSelectEntry={() => {}} />
      </TimelineProvider>
    )
    // Seed data's earliest entry is "Born" (1994), latest is "Adopted a cat" (2023)
    const titles = screen.getAllByTestId('entry-title').map((el) => el.textContent)
    expect(titles[0]).toBe('Born')
    expect(titles[titles.length - 1]).toBe('Adopted a cat')
  })

  it('shows a year marker for each distinct year present', () => {
    render(
      <TimelineProvider>
        <TimelineView onSelectEntry={() => {}} />
      </TimelineProvider>
    )
    expect(screen.getByText('1994')).toBeInTheDocument()
    expect(screen.getByText('2023')).toBeInTheDocument()
  })
})
```

**Step 2: Run test to verify it fails**

Run: `npm test -- TimelineView`
Expected: FAIL — module does not exist.

**Step 3: Write the minimal implementation**

Create `app/src/components/EntryCard.jsx`:
```jsx
const VISIBILITY_LABELS = {
  private: 'Private',
  shared: 'Shared',
  public: 'Public',
}

export default function EntryCard({ entry, viewerMode, onSelect }) {
  return (
    <button
      onClick={() => onSelect(entry)}
      className="w-full text-left p-4 rounded-lg border border-gray-200 bg-white hover:shadow-md transition-shadow"
    >
      <div className="flex items-center justify-between">
        <h3 data-testid="entry-title" className="font-medium">
          {entry.title}
        </h3>
        {viewerMode === 'me' && (
          <span className="text-xs px-2 py-0.5 rounded bg-gray-100 text-gray-600">
            {VISIBILITY_LABELS[entry.visibility]}
          </span>
        )}
      </div>
      <p className="text-sm text-gray-500">{entry.date}</p>
    </button>
  )
}
```

Create `app/src/components/TimelineView.jsx`:
```jsx
import { useTimeline } from '../context/TimelineContext'
import EntryCard from './EntryCard'

export default function TimelineView({ onSelectEntry }) {
  const { visibleEntries, viewerMode } = useTimeline()

  let lastYear = null

  return (
    <div className="max-w-2xl mx-auto p-4 flex flex-col gap-3">
      {visibleEntries.map((entry) => {
        const year = entry.date.slice(0, 4)
        const showYearMarker = year !== lastYear
        lastYear = year

        return (
          <div key={entry.id}>
            {showYearMarker && (
              <div className="text-sm font-semibold text-gray-400 mt-4 mb-2">{year}</div>
            )}
            <EntryCard entry={entry} viewerMode={viewerMode} onSelect={onSelectEntry} />
          </div>
        )
      })}
    </div>
  )
}
```

**Step 4: Run test to verify it passes**

Run: `npm test -- TimelineView`
Expected: PASS (2 tests)

**Step 5: Commit**

```bash
git add app
git commit -m "Add TimelineView and EntryCard components"
```

---

## Task 9: Entry detail view

**Files:**
- Create: `app/src/components/EntryDetail.jsx`
- Test: `app/src/components/EntryDetail.test.jsx`

**Step 1: Write the failing test**

Create `app/src/components/EntryDetail.test.jsx`:
```jsx
import { render, screen, fireEvent } from '@testing-library/react'
import { describe, it, expect } from 'vitest'
import EntryDetail from './EntryDetail'

const entry = {
  id: '1',
  date: '2020-01-01',
  title: 'Test entry',
  description: 'Full description text',
  media: [],
  visibility: 'private',
}

describe('EntryDetail', () => {
  it('renders the entry title, date, and description', () => {
    render(<EntryDetail entry={entry} onClose={() => {}} />)
    expect(screen.getByText('Test entry')).toBeInTheDocument()
    expect(screen.getByText('2020-01-01')).toBeInTheDocument()
    expect(screen.getByText('Full description text')).toBeInTheDocument()
  })

  it('calls onClose when the close button is clicked', () => {
    let closed = false
    render(<EntryDetail entry={entry} onClose={() => { closed = true }} />)
    fireEvent.click(screen.getByText('Close'))
    expect(closed).toBe(true)
  })
})
```

**Step 2: Run test to verify it fails**

Run: `npm test -- EntryDetail`
Expected: FAIL — module does not exist.

**Step 3: Write the minimal implementation**

Create `app/src/components/EntryDetail.jsx`:
```jsx
export default function EntryDetail({ entry, onClose }) {
  return (
    <div className="fixed inset-0 bg-black/40 flex items-center justify-center p-4">
      <div className="bg-white rounded-lg max-w-lg w-full p-6">
        <div className="flex justify-between items-start">
          <div>
            <h2 className="text-lg font-semibold">{entry.title}</h2>
            <p className="text-sm text-gray-500">{entry.date}</p>
          </div>
          <button onClick={onClose} className="text-gray-400 hover:text-gray-600">
            Close
          </button>
        </div>
        <p className="mt-4 text-gray-700">{entry.description}</p>
      </div>
    </div>
  )
}
```

**Step 4: Run test to verify it passes**

Run: `npm test -- EntryDetail`
Expected: PASS (2 tests)

**Step 5: Commit**

```bash
git add app
git commit -m "Add EntryDetail component"
```

---

## Task 10: Add-entry form modal

> **Amendment (post-Task 9 review):** `EntryDetail` (Task 9) was updated after
> its code review to dismiss via Escape key and backdrop click, using a shared
> `useCloseOnEscape` hook at `app/src/lib/useCloseOnEscape.js` plus an
> `onClick` handler on the outer backdrop div that checks
> `event.target === event.currentTarget`. Reuse both here: call
> `useCloseOnEscape(onCancel)` and add the same backdrop-click handler to
> `AddEntryForm`'s outer div, so both modals share consistent dismiss behavior.
> The code snippets below predate that change and don't include it — add it
> when implementing.

**Files:**
- Create: `app/src/components/AddEntryForm.jsx`
- Test: `app/src/components/AddEntryForm.test.jsx`

**Step 1: Write the failing test**

Create `app/src/components/AddEntryForm.test.jsx`:
```jsx
import { render, screen, fireEvent } from '@testing-library/react'
import { describe, it, expect } from 'vitest'
import AddEntryForm from './AddEntryForm'

describe('AddEntryForm', () => {
  it('calls onSubmit with a fully-formed entry when the form is submitted', () => {
    let submitted = null
    render(<AddEntryForm onSubmit={(entry) => { submitted = entry }} onCancel={() => {}} />)

    fireEvent.change(screen.getByLabelText('Date'), { target: { value: '2024-05-01' } })
    fireEvent.change(screen.getByLabelText('Title'), { target: { value: 'My memory' } })
    fireEvent.change(screen.getByLabelText('Description'), { target: { value: 'Details here' } })
    fireEvent.click(screen.getByText('Save'))

    expect(submitted).toMatchObject({
      date: '2024-05-01',
      title: 'My memory',
      description: 'Details here',
      visibility: 'private',
    })
    expect(submitted.id).toBeTruthy()
  })

  it('shows a contact picker only when visibility is set to shared', () => {
    render(<AddEntryForm onSubmit={() => {}} onCancel={() => {}} />)
    expect(screen.queryByLabelText('Share with')).not.toBeInTheDocument()

    fireEvent.change(screen.getByLabelText('Visibility'), { target: { value: 'shared' } })
    expect(screen.getByLabelText('Share with')).toBeInTheDocument()
  })

  it('calls onCancel when the cancel button is clicked', () => {
    let cancelled = false
    render(<AddEntryForm onSubmit={() => {}} onCancel={() => { cancelled = true }} />)
    fireEvent.click(screen.getByText('Cancel'))
    expect(cancelled).toBe(true)
  })
})
```

**Step 2: Run test to verify it fails**

Run: `npm test -- AddEntryForm`
Expected: FAIL — module does not exist.

**Step 3: Write the minimal implementation**

Create `app/src/components/AddEntryForm.jsx`:
```jsx
import { useState } from 'react'
import { contacts } from '../data/contacts'

export default function AddEntryForm({ onSubmit, onCancel }) {
  const [date, setDate] = useState('')
  const [title, setTitle] = useState('')
  const [description, setDescription] = useState('')
  const [milestoneType, setMilestoneType] = useState('general')
  const [visibility, setVisibility] = useState('private')
  const [sharedWith, setSharedWith] = useState([])

  const handleSubmit = (e) => {
    e.preventDefault()
    onSubmit({
      id: crypto.randomUUID(),
      date,
      title,
      description,
      media: [],
      milestoneType,
      visibility,
      sharedWith: visibility === 'shared' ? sharedWith : [],
      source: 'manual',
      createdAt: new Date().toISOString(),
    })
  }

  return (
    <div className="fixed inset-0 bg-black/40 flex items-center justify-center p-4">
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
```

**Step 4: Run test to verify it passes**

Run: `npm test -- AddEntryForm`
Expected: PASS (3 tests)

**Step 5: Commit**

```bash
git add app
git commit -m "Add AddEntryForm component with visibility and contact picker"
```

---

## Task 11: Wire everything together in App.jsx

**Files:**
- Modify: `app/src/App.jsx`
- Modify: `app/src/App.test.jsx`

**Step 1: Update the smoke test to wrap in TimelineProvider**

Replace contents of `app/src/App.test.jsx`:
```jsx
import { render, screen } from '@testing-library/react'
import { describe, it, expect } from 'vitest'
import App from './App'

describe('App', () => {
  it('renders the header and timeline', () => {
    render(<App />)
    expect(screen.getByText('Timeline')).toBeInTheDocument()
  })

  it('opens the add-entry form when "+ Add entry" is clicked', () => {
    render(<App />)
    screen.getByText('+ Add entry').click()
    expect(screen.getByText('Add entry')).toBeInTheDocument()
  })
})
```

**Step 2: Run test to verify it fails**

Run: `npm test -- App.test`
Expected: FAIL — current `App.jsx` doesn't render Header/Timeline yet.

**Step 3: Rewrite `app/src/App.jsx`**

```jsx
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
```

**Step 4: Run test to verify it passes**

Run: `npm test -- App.test`
Expected: PASS (2 tests)

**Step 5: Run the full test suite**

Run: `npm test`
Expected: All tests pass.

**Step 6: Commit**

```bash
git add app
git commit -m "Wire Header, TimelineView, EntryDetail, and AddEntryForm together in App"
```

---

## Task 12: Manual verification in the browser

**Step 1: Start the dev server**

Run: `npm run dev` (from `app/`)

**Step 2: Manually verify (use the `run` skill/browser to check this rather than assuming):**
- Timeline renders seeded entries in chronological order with year markers.
- Clicking an entry card opens the detail view; Close dismisses it.
- "+ Add entry" opens the form; submitting adds a new card to the timeline at the correct chronological position.
- Switching "View as" to Friend hides the private entry but shows the shared one (since seed data shares with `friend-1`, which is the mocked friend).
- Switching to Public hides both private and shared entries, showing only public ones.
- Reloading the page preserves any entry added during the session (localStorage persistence).

**Step 3: Fix any visual/UX issues found, then commit**

```bash
git add app
git commit -m "Polish based on manual verification"
```
