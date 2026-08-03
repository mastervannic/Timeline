# Supabase Backend + Multi-User Auth Implementation Plan

> **For Claude:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Replace the UI prototype's mock data and `localStorage` persistence with a real, multi-user Supabase backend — real signup/login, real user-to-user contacts, and per-entry visibility enforced by Postgres Row Level Security instead of client-side simulation.

**Architecture:** `@supabase/supabase-js` talks directly to Supabase (Postgres + Auth) from the frontend — no separate API server. RLS policies on `profiles`/`contacts`/`entries` enforce who can see what; the frontend no longer does its own visibility filtering. `react-router-dom` adds real navigation (`/login`, `/signup`, `/` for your own timeline, `/u/:username` for someone else's).

**Tech Stack:** React 19, Vite, Tailwind (existing), `@supabase/supabase-js`, `react-router-dom`, Vitest + React Testing Library (existing), Supabase Postgres + Auth + RLS.

**Design reference:** `docs/plans/2026-08-04-supabase-backend-design.md`

---

## Task 1: Dependencies and Supabase client module

**Files:**
- Modify: `app/package.json`
- Create: `app/src/lib/supabaseClient.js`
- Test: `app/src/lib/supabaseClient.test.js`

**Step 1: Install dependencies**

```bash
cd app
npm install @supabase/supabase-js react-router-dom
```

**Step 2: Write the failing test**

Create `app/src/lib/supabaseClient.test.js`:
```js
import { describe, it, expect } from 'vitest'
import { supabase } from './supabaseClient'

describe('supabaseClient', () => {
  it('exports a configured Supabase client', () => {
    expect(supabase).toBeTruthy()
    expect(typeof supabase.from).toBe('function')
    expect(typeof supabase.auth.signUp).toBe('function')
  })
})
```

**Step 3: Run test to verify it fails**

Run: `npm test -- supabaseClient`
Expected: FAIL — module does not exist.

**Step 4: Write the minimal implementation**

Create `app/src/lib/supabaseClient.js`:
```js
import { createClient } from '@supabase/supabase-js'

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL
const supabaseKey = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY

if (!supabaseUrl || !supabaseKey) {
  throw new Error(
    'Missing VITE_SUPABASE_URL or VITE_SUPABASE_PUBLISHABLE_KEY. Copy app/.env.example to app/.env and fill in your Supabase project values.'
  )
}

export const supabase = createClient(supabaseUrl, supabaseKey)
```

**Step 5: Run test to verify it passes**

Run: `npm test -- supabaseClient`
Expected: PASS (1 test). The `app/.env` file (created earlier, gitignored) already has real `VITE_SUPABASE_URL`/`VITE_SUPABASE_PUBLISHABLE_KEY` values, so this connects to the real project config (no network call happens just from creating the client).

**Step 6: Commit**

```bash
cd ..
git add app/package.json app/package-lock.json app/src/lib/supabaseClient.js app/src/lib/supabaseClient.test.js
git commit -m "Add Supabase client and react-router-dom dependency"
```

---

## Task 2: Database schema and Row Level Security (manual step)

**This task cannot be automated by an implementer subagent** — it requires running SQL in the Supabase dashboard, which only the project owner can access. If you're a subagent executing this plan and hit this task, stop and ask the user to run it, then wait for confirmation before continuing.

**Files:**
- Create: `supabase/schema.sql` (repo root, for reference/version history — not auto-applied)

**Step 1: Create the schema file**

Create `supabase/schema.sql` at the repo root (`//192.168.1.250/Documents/Documents/@@ My Projects @@/Websites/Timeline/supabase/schema.sql`):

```sql
-- Timeline: Supabase schema + Row Level Security
-- Run this once in the Supabase Dashboard SQL Editor (Project > SQL Editor > New query).

create extension if not exists pgcrypto;

-- profiles ------------------------------------------------------------

create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  username text unique not null,
  created_at timestamptz not null default now()
);

alter table public.profiles enable row level security;

create policy "profiles are readable by any authenticated user"
  on public.profiles for select
  to authenticated
  using (true);

create policy "users can insert their own profile"
  on public.profiles for insert
  to authenticated
  with check (id = auth.uid());

create policy "users can update their own profile"
  on public.profiles for update
  to authenticated
  using (id = auth.uid());

-- contacts ------------------------------------------------------------

create table public.contacts (
  id uuid primary key default gen_random_uuid(),
  requester_id uuid not null references public.profiles(id) on delete cascade,
  addressee_id uuid not null references public.profiles(id) on delete cascade,
  status text not null default 'pending' check (status in ('pending', 'accepted')),
  created_at timestamptz not null default now(),
  unique (requester_id, addressee_id)
);

alter table public.contacts enable row level security;

create policy "users can view their own contact rows"
  on public.contacts for select
  to authenticated
  using (requester_id = auth.uid() or addressee_id = auth.uid());

create policy "users can send a contact request"
  on public.contacts for insert
  to authenticated
  with check (requester_id = auth.uid());

create policy "addressee can update status"
  on public.contacts for update
  to authenticated
  using (addressee_id = auth.uid());

create policy "either party can delete or decline"
  on public.contacts for delete
  to authenticated
  using (requester_id = auth.uid() or addressee_id = auth.uid());

-- helper: are two users accepted contacts? (security definer avoids
-- RLS recursion when checked from the entries policy below)
create or replace function public.are_contacts(user_a uuid, user_b uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.contacts
    where status = 'accepted'
      and ((requester_id = user_a and addressee_id = user_b)
        or (requester_id = user_b and addressee_id = user_a))
  );
$$;

-- entries ---------------------------------------------------------------

create table public.entries (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references public.profiles(id) on delete cascade,
  date date not null,
  title text not null,
  description text not null default '',
  media jsonb not null default '[]',
  milestone_type text not null default 'general',
  visibility text not null default 'private' check (visibility in ('private', 'shared', 'public')),
  shared_with uuid[] not null default '{}',
  source text not null default 'manual',
  created_at timestamptz not null default now()
);

alter table public.entries enable row level security;

create policy "owners can do everything with their entries"
  on public.entries for all
  to authenticated
  using (owner_id = auth.uid())
  with check (owner_id = auth.uid());

create policy "others can view shared or public entries"
  on public.entries for select
  to authenticated
  using (
    visibility = 'public'
    or (
      visibility = 'shared'
      and auth.uid() = any(shared_with)
      and public.are_contacts(auth.uid(), owner_id)
    )
  );
```

**Step 2: Run it**

1. Open your Supabase project dashboard (`https://fztjiraqicoeqqbnlocu.supabase.co` → the project's own dashboard is at `https://supabase.com/dashboard/project/fztjiraqicoeqqbnlocu`).
2. Go to **SQL Editor** → **New query**.
3. Paste the entire contents of `supabase/schema.sql` and click **Run**.
4. Expected: "Success. No rows returned."

**Step 3: Disable email confirmation for local dev**

Since this project isn't sending real confirmation emails yet: go to **Authentication → Providers → Email**, and turn **off** "Confirm email". Without this, `signUp()` won't return an active session immediately, which the app currently requires (it inserts the `profiles` row right after signup). Revisit this before any real public launch.

**Step 4: Verify**

Go to **Table Editor** in the dashboard and confirm `profiles`, `contacts`, and `entries` tables all exist.

**Step 5: Commit the schema file**

```bash
git add supabase/schema.sql
git commit -m "Add Supabase schema and RLS policies"
```

---

## Task 3: Auth logic (signup/login/logout) with tests

**Files:**
- Create: `app/src/lib/auth.js`
- Test: `app/src/lib/auth.test.js`

**Step 1: Write the failing tests**

Create `app/src/lib/auth.test.js`:
```js
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { signUp, logIn, logOut } from './auth'
import { supabase } from './supabaseClient'

vi.mock('./supabaseClient', () => ({
  supabase: {
    auth: {
      signUp: vi.fn(),
      signInWithPassword: vi.fn(),
      signOut: vi.fn(),
    },
    from: vi.fn(),
  },
}))

describe('signUp', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('creates an auth user then inserts a profile row with the chosen username', async () => {
    supabase.auth.signUp.mockResolvedValue({
      data: { user: { id: 'user-1' } },
      error: null,
    })
    const insert = vi.fn().mockResolvedValue({ error: null })
    supabase.from.mockReturnValue({ insert })

    const result = await signUp({ email: 'a@example.com', password: 'hunter22', username: 'alice' })

    expect(supabase.auth.signUp).toHaveBeenCalledWith({ email: 'a@example.com', password: 'hunter22' })
    expect(supabase.from).toHaveBeenCalledWith('profiles')
    expect(insert).toHaveBeenCalledWith({ id: 'user-1', username: 'alice' })
    expect(result.error).toBeNull()
  })

  it('returns the error and does not insert a profile if auth signup fails', async () => {
    supabase.auth.signUp.mockResolvedValue({ data: { user: null }, error: { message: 'Email taken' } })

    const result = await signUp({ email: 'a@example.com', password: 'hunter22', username: 'alice' })

    expect(supabase.from).not.toHaveBeenCalled()
    expect(result.error.message).toBe('Email taken')
  })
})

describe('logIn', () => {
  it('calls signInWithPassword with the given credentials', async () => {
    supabase.auth.signInWithPassword.mockResolvedValue({ data: {}, error: null })
    const result = await logIn({ email: 'a@example.com', password: 'hunter22' })
    expect(supabase.auth.signInWithPassword).toHaveBeenCalledWith({ email: 'a@example.com', password: 'hunter22' })
    expect(result.error).toBeNull()
  })
})

describe('logOut', () => {
  it('calls signOut', async () => {
    supabase.auth.signOut.mockResolvedValue({ error: null })
    await logOut()
    expect(supabase.auth.signOut).toHaveBeenCalled()
  })
})
```

**Step 2: Run test to verify it fails**

Run: `npm test -- auth.test`
Expected: FAIL — module does not exist.

**Step 3: Write the minimal implementation**

Create `app/src/lib/auth.js`:
```js
import { supabase } from './supabaseClient'

export async function signUp({ email, password, username }) {
  const { data, error } = await supabase.auth.signUp({ email, password })
  if (error) return { error }

  const { error: profileError } = await supabase
    .from('profiles')
    .insert({ id: data.user.id, username })

  return { error: profileError ?? null }
}

export async function logIn({ email, password }) {
  const { error } = await supabase.auth.signInWithPassword({ email, password })
  return { error }
}

export async function logOut() {
  await supabase.auth.signOut()
}
```

**Step 4: Run test to verify it passes**

Run: `npm test -- auth.test`
Expected: PASS (3 tests)

**Step 5: Commit**

```bash
git add app/src/lib/auth.js app/src/lib/auth.test.js
git commit -m "Add signUp/logIn/logOut auth functions"
```

---

## Task 4: AuthContext (session state)

**Files:**
- Create: `app/src/context/AuthContext.jsx`
- Test: `app/src/context/AuthContext.test.jsx`

**Step 1: Write the failing test**

Create `app/src/context/AuthContext.test.jsx`:
```jsx
import { render, screen, waitFor } from '@testing-library/react'
import { describe, it, expect, vi } from 'vitest'
import { AuthProvider, useAuth } from './AuthContext'
import { supabase } from '../lib/supabaseClient'

vi.mock('../lib/supabaseClient', () => ({
  supabase: {
    auth: {
      getSession: vi.fn(),
      onAuthStateChange: vi.fn(() => ({ data: { subscription: { unsubscribe: vi.fn() } } })),
    },
  },
}))

function TestConsumer() {
  const { session, loading } = useAuth()
  if (loading) return <div>loading</div>
  return <div>{session ? `logged in as ${session.user.id}` : 'logged out'}</div>
}

describe('AuthContext', () => {
  it('exposes the current session once loaded', async () => {
    supabase.auth.getSession.mockResolvedValue({ data: { session: { user: { id: 'user-1' } } } })

    render(
      <AuthProvider>
        <TestConsumer />
      </AuthProvider>
    )

    await waitFor(() => expect(screen.getByText('logged in as user-1')).toBeInTheDocument())
  })

  it('shows logged out when there is no session', async () => {
    supabase.auth.getSession.mockResolvedValue({ data: { session: null } })

    render(
      <AuthProvider>
        <TestConsumer />
      </AuthProvider>
    )

    await waitFor(() => expect(screen.getByText('logged out')).toBeInTheDocument())
  })
})
```

**Step 2: Run test to verify it fails**

Run: `npm test -- AuthContext`
Expected: FAIL — module does not exist.

**Step 3: Write the minimal implementation**

Create `app/src/context/AuthContext.jsx`:
```jsx
import { createContext, useContext, useEffect, useState } from 'react'
import { supabase } from '../lib/supabaseClient'

const AuthContext = createContext(null)

export function AuthProvider({ children }) {
  const [session, setSession] = useState(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => {
      setSession(data.session)
      setLoading(false)
    })

    const { data: listener } = supabase.auth.onAuthStateChange((_event, newSession) => {
      setSession(newSession)
    })

    return () => listener.subscription.unsubscribe()
  }, [])

  return (
    <AuthContext.Provider value={{ session, loading }}>{children}</AuthContext.Provider>
  )
}

export function useAuth() {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth must be used within an AuthProvider')
  return ctx
}
```

**Step 4: Run test to verify it passes**

Run: `npm test -- AuthContext`
Expected: PASS (2 tests)

**Step 5: Commit**

```bash
git add app/src/context/AuthContext.jsx app/src/context/AuthContext.test.jsx
git commit -m "Add AuthContext for session state"
```

---

## Task 5: Login and Signup forms

**Files:**
- Create: `app/src/components/LoginForm.jsx`
- Create: `app/src/components/SignupForm.jsx`
- Test: `app/src/components/LoginForm.test.jsx`
- Test: `app/src/components/SignupForm.test.jsx`

**Step 1: Write the failing tests**

Create `app/src/components/LoginForm.test.jsx`:
```jsx
import { render, screen, fireEvent, waitFor } from '@testing-library/react'
import { describe, it, expect, vi } from 'vitest'
import LoginForm from './LoginForm'
import { logIn } from '../lib/auth'

vi.mock('../lib/auth', () => ({ logIn: vi.fn() }))

describe('LoginForm', () => {
  it('calls logIn with the entered email and password on submit', async () => {
    logIn.mockResolvedValue({ error: null })
    render(<LoginForm />)

    fireEvent.change(screen.getByLabelText('Email'), { target: { value: 'a@example.com' } })
    fireEvent.change(screen.getByLabelText('Password'), { target: { value: 'hunter22' } })
    fireEvent.click(screen.getByText('Log in'))

    await waitFor(() => {
      expect(logIn).toHaveBeenCalledWith({ email: 'a@example.com', password: 'hunter22' })
    })
  })

  it('shows an error message when logIn fails', async () => {
    logIn.mockResolvedValue({ error: { message: 'Invalid credentials' } })
    render(<LoginForm />)

    fireEvent.change(screen.getByLabelText('Email'), { target: { value: 'a@example.com' } })
    fireEvent.change(screen.getByLabelText('Password'), { target: { value: 'wrong' } })
    fireEvent.click(screen.getByText('Log in'))

    await waitFor(() => expect(screen.getByText('Invalid credentials')).toBeInTheDocument())
  })
})
```

Create `app/src/components/SignupForm.test.jsx`:
```jsx
import { render, screen, fireEvent, waitFor } from '@testing-library/react'
import { describe, it, expect, vi } from 'vitest'
import SignupForm from './SignupForm'
import { signUp } from '../lib/auth'

vi.mock('../lib/auth', () => ({ signUp: vi.fn() }))

describe('SignupForm', () => {
  it('calls signUp with email, password, and username on submit', async () => {
    signUp.mockResolvedValue({ error: null })
    render(<SignupForm />)

    fireEvent.change(screen.getByLabelText('Username'), { target: { value: 'alice' } })
    fireEvent.change(screen.getByLabelText('Email'), { target: { value: 'a@example.com' } })
    fireEvent.change(screen.getByLabelText('Password'), { target: { value: 'hunter22' } })
    fireEvent.click(screen.getByText('Sign up'))

    await waitFor(() => {
      expect(signUp).toHaveBeenCalledWith({ email: 'a@example.com', password: 'hunter22', username: 'alice' })
    })
  })

  it('shows an error message when signUp fails', async () => {
    signUp.mockResolvedValue({ error: { message: 'Username taken' } })
    render(<SignupForm />)

    fireEvent.change(screen.getByLabelText('Username'), { target: { value: 'alice' } })
    fireEvent.change(screen.getByLabelText('Email'), { target: { value: 'a@example.com' } })
    fireEvent.change(screen.getByLabelText('Password'), { target: { value: 'hunter22' } })
    fireEvent.click(screen.getByText('Sign up'))

    await waitFor(() => expect(screen.getByText('Username taken')).toBeInTheDocument())
  })
})
```

**Step 2: Run tests to verify they fail**

Run: `npm test -- LoginForm SignupForm`
Expected: FAIL — modules do not exist.

**Step 3: Write the minimal implementation**

Create `app/src/components/LoginForm.jsx`:
```jsx
import { useState } from 'react'
import { logIn } from '../lib/auth'

export default function LoginForm() {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState(null)

  const handleSubmit = async (e) => {
    e.preventDefault()
    setError(null)
    const { error } = await logIn({ email, password })
    if (error) setError(error.message)
  }

  return (
    <form onSubmit={handleSubmit} className="max-w-sm mx-auto mt-16 flex flex-col gap-3 p-6 border rounded-lg">
      <h2 className="text-lg font-semibold">Log in</h2>
      {error && <p className="text-sm text-red-600">{error}</p>}
      <label className="flex flex-col text-sm">
        Email
        <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} required
          className="border rounded px-2 py-1" />
      </label>
      <label className="flex flex-col text-sm">
        Password
        <input type="password" value={password} onChange={(e) => setPassword(e.target.value)} required
          className="border rounded px-2 py-1" />
      </label>
      <button type="submit" className="px-3 py-1 rounded bg-blue-600 text-white">
        Log in
      </button>
    </form>
  )
}
```

Create `app/src/components/SignupForm.jsx`:
```jsx
import { useState } from 'react'
import { signUp } from '../lib/auth'

export default function SignupForm() {
  const [username, setUsername] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState(null)

  const handleSubmit = async (e) => {
    e.preventDefault()
    setError(null)
    const { error } = await signUp({ email, password, username })
    if (error) setError(error.message)
  }

  return (
    <form onSubmit={handleSubmit} className="max-w-sm mx-auto mt-16 flex flex-col gap-3 p-6 border rounded-lg">
      <h2 className="text-lg font-semibold">Sign up</h2>
      {error && <p className="text-sm text-red-600">{error}</p>}
      <label className="flex flex-col text-sm">
        Username
        <input type="text" value={username} onChange={(e) => setUsername(e.target.value)} required
          className="border rounded px-2 py-1" />
      </label>
      <label className="flex flex-col text-sm">
        Email
        <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} required
          className="border rounded px-2 py-1" />
      </label>
      <label className="flex flex-col text-sm">
        Password
        <input type="password" value={password} onChange={(e) => setPassword(e.target.value)} required
          className="border rounded px-2 py-1" />
      </label>
      <button type="submit" className="px-3 py-1 rounded bg-green-600 text-white">
        Sign up
      </button>
    </form>
  )
}
```

**Step 4: Run tests to verify they pass**

Run: `npm test -- LoginForm SignupForm`
Expected: PASS (4 tests)

**Step 5: Commit**

```bash
git add app/src/components/LoginForm.jsx app/src/components/LoginForm.test.jsx app/src/components/SignupForm.jsx app/src/components/SignupForm.test.jsx
git commit -m "Add LoginForm and SignupForm components"
```

---

## Task 6: Replace viewerMode with isOwnTimeline in EntryCard/EntryDetail/VisibilityBadge

The prototype's "View as: Me/Friend/Public" simulation is being removed — viewing another person's timeline is now real navigation (`/u/:username`), and RLS already filters what's returned. The only remaining client-side decision is: **am I looking at my own timeline?** If yes, show visibility badges (so you can see what's private/shared/public at a glance); if no, don't.

**Files:**
- Modify: `app/src/components/VisibilityBadge.jsx`
- Modify: `app/src/components/EntryCard.jsx`
- Modify: `app/src/components/EntryDetail.jsx`
- Modify: `app/src/components/VisibilityBadge.test.jsx` (create if it doesn't already exist as a separate file — check first, it may only be tested indirectly via EntryCard/EntryDetail tests)
- Modify: `app/src/components/EntryCard.test.jsx`
- Modify: `app/src/components/EntryDetail.test.jsx`

**Step 1: Update the tests first**

In `app/src/components/EntryCard.test.jsx`, replace every `viewerMode="me"` with `isOwnTimeline={true}` and every `viewerMode="friend"` with `isOwnTimeline={false}`. Do the same in `app/src/components/EntryDetail.test.jsx`.

**Step 2: Run tests to verify they fail**

Run: `npm test -- EntryCard EntryDetail`
Expected: FAIL — components don't accept `isOwnTimeline` yet, badge visibility assertions fail.

**Step 3: Update the implementations**

In `app/src/components/VisibilityBadge.jsx`, replace the `VIEWER_MODES` import/check:
```jsx
import { VISIBILITY_LABELS } from '../lib/visibilityLabels'

export default function VisibilityBadge({ visibility, isOwnTimeline }) {
  if (!isOwnTimeline) return null

  return (
    <span className="text-xs px-2 py-0.5 rounded bg-gray-100 text-gray-600">
      {VISIBILITY_LABELS[visibility]}
    </span>
  )
}
```

In `app/src/components/EntryCard.jsx`, change the prop name from `viewerMode` to `isOwnTimeline` (both in the function signature and the `<VisibilityBadge>` call).

In `app/src/components/EntryDetail.jsx`, same change: `viewerMode` → `isOwnTimeline`.

**Step 4: Run tests to verify they pass**

Run: `npm test -- EntryCard EntryDetail`
Expected: PASS

**Step 5: Update TimelineView.jsx**

`app/src/components/TimelineView.jsx` currently reads `viewerMode` from `useTimeline()` and passes it to `EntryCard`. Since `TimelineContext` is being rewritten in the next task, leave a placeholder for now: change the prop it receives to `isOwnTimeline` (passed in from a parent, not derived from context) and update `app/src/components/TimelineView.test.jsx` accordingly (replace the `TimelineProvider`-based viewer-mode assumptions — this test will be revisited fully in Task 7 once `TimelineContext` changes shape, so at minimum make it compile and pass with the new prop name).

**Step 6: Run the full suite**

Run: `npm test`
Expected: Some `TimelineContext`/`TimelineView`/`App` tests may still reference old APIs — that's expected and will be resolved in Task 7. Confirm `EntryCard.test.jsx`, `EntryDetail.test.jsx`, and any standalone `VisibilityBadge` tests pass cleanly.

**Step 7: Commit**

```bash
git add app/src/components/VisibilityBadge.jsx app/src/components/EntryCard.jsx app/src/components/EntryCard.test.jsx app/src/components/EntryDetail.jsx app/src/components/EntryDetail.test.jsx app/src/components/TimelineView.jsx
git commit -m "Replace viewerMode simulation with isOwnTimeline prop"
```

---

## Task 7: Rewrite TimelineContext for Supabase; remove mock data and client-side visibility filtering

**Files:**
- Modify: `app/src/context/TimelineContext.jsx`
- Modify: `app/src/context/TimelineContext.test.jsx`
- Modify: `app/src/components/TimelineView.jsx`
- Modify: `app/src/components/TimelineView.test.jsx`
- Delete: `app/src/lib/visibility.js`
- Delete: `app/src/lib/visibility.test.js`
- Delete: `app/src/data/seedEntries.js`
- Delete: `app/src/data/contacts.js`

**Step 1: Write the failing test**

Replace `app/src/context/TimelineContext.test.jsx`:
```jsx
import { render, screen, fireEvent, waitFor } from '@testing-library/react'
import { describe, it, expect, vi } from 'vitest'
import { TimelineProvider, useTimeline } from './TimelineContext'
import { supabase } from '../lib/supabaseClient'

vi.mock('../lib/supabaseClient', () => ({
  supabase: { from: vi.fn() },
}))

function TestConsumer() {
  const { entries, addEntry } = useTimeline()
  return (
    <div>
      <div data-testid="count">{entries.length}</div>
      <button
        onClick={() =>
          addEntry({
            date: '2024-05-01',
            title: 'Test entry',
            description: '',
            media: [],
            milestoneType: 'general',
            visibility: 'public',
            sharedWith: [],
          })
        }
      >
        add
      </button>
    </div>
  )
}

function mockSelectChain(resolvedRows) {
  const order = vi.fn().mockResolvedValue({ data: resolvedRows, error: null })
  const eq = vi.fn(() => ({ order }))
  const select = vi.fn(() => ({ eq }))
  return { select, eq, order }
}

describe('TimelineContext', () => {
  it('loads entries for the given ownerId on mount', async () => {
    const chain = mockSelectChain([{ id: '1', title: 'Existing', date: '2020-01-01' }])
    supabase.from.mockReturnValue({ select: chain.select })

    render(
      <TimelineProvider ownerId="owner-1">
        <TestConsumer />
      </TimelineProvider>
    )

    await waitFor(() => expect(screen.getByTestId('count').textContent).toBe('1'))
    expect(supabase.from).toHaveBeenCalledWith('entries')
    expect(chain.eq).toHaveBeenCalledWith('owner_id', 'owner-1')
  })

  it('addEntry inserts a row scoped to ownerId and refetches', async () => {
    const chain = mockSelectChain([])
    const insert = vi.fn().mockResolvedValue({ error: null })
    supabase.from.mockReturnValue({ select: chain.select, insert })

    render(
      <TimelineProvider ownerId="owner-1">
        <TestConsumer />
      </TimelineProvider>
    )

    await waitFor(() => expect(screen.getByTestId('count').textContent).toBe('0'))
    fireEvent.click(screen.getByText('add'))

    await waitFor(() => {
      expect(insert).toHaveBeenCalledWith(
        expect.objectContaining({ owner_id: 'owner-1', title: 'Test entry' })
      )
    })
  })
})
```

**Step 2: Run test to verify it fails**

Run: `npm test -- TimelineContext`
Expected: FAIL — current implementation doesn't match this API.

**Step 3: Write the minimal implementation**

Replace `app/src/context/TimelineContext.jsx`:
```jsx
import { createContext, useContext, useState, useEffect, useCallback } from 'react'
import { supabase } from '../lib/supabaseClient'

const TimelineContext = createContext(null)

export function TimelineProvider({ ownerId, children }) {
  const [entries, setEntries] = useState([])
  const [loading, setLoading] = useState(true)

  const fetchEntries = useCallback(async () => {
    setLoading(true)
    const { data, error } = await supabase
      .from('entries')
      .select('*')
      .eq('owner_id', ownerId)
      .order('date', { ascending: true })

    if (!error) setEntries(data ?? [])
    setLoading(false)
  }, [ownerId])

  useEffect(() => {
    fetchEntries()
  }, [fetchEntries])

  const addEntry = async (entry) => {
    const { error } = await supabase.from('entries').insert({
      owner_id: ownerId,
      date: entry.date,
      title: entry.title,
      description: entry.description,
      media: entry.media,
      milestone_type: entry.milestoneType,
      visibility: entry.visibility,
      shared_with: entry.sharedWith,
      source: entry.source ?? 'manual',
    })
    if (!error) await fetchEntries()
    return { error }
  }

  return (
    <TimelineContext.Provider value={{ entries, loading, addEntry }}>
      {children}
    </TimelineContext.Provider>
  )
}

export function useTimeline() {
  const ctx = useContext(TimelineContext)
  if (!ctx) throw new Error('useTimeline must be used within a TimelineProvider')
  return ctx
}
```

Note: `AddEntryForm` currently generates `id`/`createdAt` client-side via `crypto.randomUUID()`/`new Date().toISOString()` — Postgres now generates `id` (`default gen_random_uuid()`) and `created_at` (`default now()`) itself, so `AddEntryForm`'s submitted object no longer needs those fields to be meaningful; `TimelineContext.addEntry` above simply ignores them if present. (No change to `AddEntryForm.jsx` required for this reason alone — leave it as-is unless a later step says otherwise.)

**Step 4: Update TimelineView to use `entries` (already-filtered by RLS) instead of `visibleEntries`**

In `app/src/components/TimelineView.jsx`, change `const { visibleEntries, viewerMode } = useTimeline()` to `const { entries } = useTimeline()`, iterate `entries` instead of `visibleEntries`, and accept `isOwnTimeline` as a prop (passed through to `EntryCard`) instead of deriving a `viewerMode`.

Update `app/src/components/TimelineView.test.jsx` to wrap in `<TimelineProvider ownerId="owner-1">`, mock `supabase.from` similarly to the `TimelineContext` test above, and pass `isOwnTimeline={true}`/`isOwnTimeline={false}` directly as a prop instead of switching a viewer-mode button (that UI is gone — see Task 6).

**Step 5: Run test to verify it passes**

Run: `npm test -- TimelineContext TimelineView`
Expected: PASS

**Step 6: Delete obsolete files**

```bash
rm app/src/lib/visibility.js app/src/lib/visibility.test.js app/src/data/seedEntries.js app/src/data/contacts.js
```

Check for any remaining imports of these (there shouldn't be any after Task 6 and this task, but verify):
```bash
grep -rn "lib/visibility'" app/src --include="*.jsx" --include="*.js"
grep -rn "data/seedEntries\|data/contacts" app/src --include="*.jsx" --include="*.js"
```
If anything shows up, fix the import before continuing (Task 9 handles `AddEntryForm`'s contacts import specifically).

**Step 7: Run the full suite**

Run: `npm test`
Expected: All remaining tests pass except `App.test.jsx` (App.jsx still references the old shape — fixed in Task 10) and `AddEntryForm.test.jsx` if it imports the deleted `contacts.js` (fixed in Task 9). Note which tests are still red and confirm the reason matches these known gaps, not something else.

**Step 8: Commit**

```bash
git add -A app/src docs/plans
git commit -m "Rewrite TimelineContext for Supabase; remove mock data and client-side visibility filtering"
```

---

## Task 8: Contacts data layer

**Files:**
- Create: `app/src/lib/contactsApi.js`
- Test: `app/src/lib/contactsApi.test.js`

**Step 1: Write the failing tests**

Create `app/src/lib/contactsApi.test.js`:
```js
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { searchUsersByUsername, sendContactRequest, listContacts, acceptContact, declineContact } from './contactsApi'
import { supabase } from './supabaseClient'

vi.mock('./supabaseClient', () => ({
  supabase: { from: vi.fn() },
}))

describe('contactsApi', () => {
  beforeEach(() => vi.clearAllMocks())

  it('searchUsersByUsername queries profiles with ilike', async () => {
    const limit = vi.fn().mockResolvedValue({ data: [{ id: 'u2', username: 'bob' }], error: null })
    const ilike = vi.fn(() => ({ limit }))
    const select = vi.fn(() => ({ ilike }))
    supabase.from.mockReturnValue({ select })

    const result = await searchUsersByUsername('bo')

    expect(supabase.from).toHaveBeenCalledWith('profiles')
    expect(ilike).toHaveBeenCalledWith('username', '%bo%')
    expect(result).toEqual([{ id: 'u2', username: 'bob' }])
  })

  it('sendContactRequest inserts a pending contact row', async () => {
    const insert = vi.fn().mockResolvedValue({ error: null })
    supabase.from.mockReturnValue({ insert })

    await sendContactRequest({ requesterId: 'u1', addresseeId: 'u2' })

    expect(insert).toHaveBeenCalledWith({ requester_id: 'u1', addressee_id: 'u2', status: 'pending' })
  })

  it('listContacts fetches all contact rows involving the given user', async () => {
    const or = vi.fn().mockResolvedValue({ data: [], error: null })
    const select = vi.fn(() => ({ or }))
    supabase.from.mockReturnValue({ select })

    await listContacts('u1')

    expect(or).toHaveBeenCalledWith('requester_id.eq.u1,addressee_id.eq.u1')
  })

  it('acceptContact updates status to accepted', async () => {
    const eq = vi.fn().mockResolvedValue({ error: null })
    const update = vi.fn(() => ({ eq }))
    supabase.from.mockReturnValue({ update })

    await acceptContact('contact-1')

    expect(update).toHaveBeenCalledWith({ status: 'accepted' })
    expect(eq).toHaveBeenCalledWith('id', 'contact-1')
  })

  it('declineContact deletes the row', async () => {
    const eq = vi.fn().mockResolvedValue({ error: null })
    const del = vi.fn(() => ({ eq }))
    supabase.from.mockReturnValue({ delete: del })

    await declineContact('contact-1')

    expect(del).toHaveBeenCalled()
    expect(eq).toHaveBeenCalledWith('id', 'contact-1')
  })
})
```

**Step 2: Run test to verify it fails**

Run: `npm test -- contactsApi`
Expected: FAIL — module does not exist.

**Step 3: Write the minimal implementation**

Create `app/src/lib/contactsApi.js`:
```js
import { supabase } from './supabaseClient'

export async function searchUsersByUsername(query) {
  const { data, error } = await supabase
    .from('profiles')
    .select('id, username')
    .ilike('username', `%${query}%`)
    .limit(10)
  if (error) throw error
  return data
}

export async function sendContactRequest({ requesterId, addresseeId }) {
  const { error } = await supabase
    .from('contacts')
    .insert({ requester_id: requesterId, addressee_id: addresseeId, status: 'pending' })
  return { error }
}

export async function listContacts(userId) {
  const { data, error } = await supabase
    .from('contacts')
    .select('*')
    .or(`requester_id.eq.${userId},addressee_id.eq.${userId}`)
  if (error) throw error
  return data
}

export async function acceptContact(contactId) {
  const { error } = await supabase.from('contacts').update({ status: 'accepted' }).eq('id', contactId)
  return { error }
}

export async function declineContact(contactId) {
  const { error } = await supabase.from('contacts').delete().eq('id', contactId)
  return { error }
}
```

**Step 4: Run test to verify it passes**

Run: `npm test -- contactsApi`
Expected: PASS (5 tests)

**Step 5: Commit**

```bash
git add app/src/lib/contactsApi.js app/src/lib/contactsApi.test.js
git commit -m "Add contacts data layer (search, request, list, accept, decline)"
```

---

## Task 9: ContactsPanel component; update AddEntryForm to use real contacts

**Files:**
- Create: `app/src/components/ContactsPanel.jsx`
- Test: `app/src/components/ContactsPanel.test.jsx`
- Modify: `app/src/components/AddEntryForm.jsx`
- Modify: `app/src/components/AddEntryForm.test.jsx`

**Step 1: Write the failing test**

Create `app/src/components/ContactsPanel.test.jsx`:
```jsx
import { render, screen, fireEvent, waitFor } from '@testing-library/react'
import { describe, it, expect, vi } from 'vitest'
import ContactsPanel from './ContactsPanel'
import * as contactsApi from '../lib/contactsApi'

vi.mock('../lib/contactsApi')

describe('ContactsPanel', () => {
  it('searches and shows results with an Add button', async () => {
    contactsApi.listContacts.mockResolvedValue([])
    contactsApi.searchUsersByUsername.mockResolvedValue([{ id: 'u2', username: 'bob' }])

    render(<ContactsPanel currentUserId="u1" />)

    fireEvent.change(screen.getByPlaceholderText('Search by username'), { target: { value: 'bob' } })
    fireEvent.click(screen.getByText('Search'))

    await waitFor(() => expect(screen.getByText('bob')).toBeInTheDocument())
    expect(screen.getByText('Add')).toBeInTheDocument()
  })

  it('sends a contact request when Add is clicked', async () => {
    contactsApi.listContacts.mockResolvedValue([])
    contactsApi.searchUsersByUsername.mockResolvedValue([{ id: 'u2', username: 'bob' }])
    contactsApi.sendContactRequest.mockResolvedValue({ error: null })

    render(<ContactsPanel currentUserId="u1" />)
    fireEvent.change(screen.getByPlaceholderText('Search by username'), { target: { value: 'bob' } })
    fireEvent.click(screen.getByText('Search'))
    await waitFor(() => screen.getByText('Add'))
    fireEvent.click(screen.getByText('Add'))

    await waitFor(() => {
      expect(contactsApi.sendContactRequest).toHaveBeenCalledWith({ requesterId: 'u1', addresseeId: 'u2' })
    })
  })

  it('shows a pending incoming request with accept/decline', async () => {
    contactsApi.listContacts.mockResolvedValue([
      { id: 'c1', requester_id: 'u3', addressee_id: 'u1', status: 'pending' },
    ])

    render(<ContactsPanel currentUserId="u1" />)

    await waitFor(() => expect(screen.getByText('Accept')).toBeInTheDocument())
    expect(screen.getByText('Decline')).toBeInTheDocument()
  })
})
```

**Step 2: Run test to verify it fails**

Run: `npm test -- ContactsPanel`
Expected: FAIL — module does not exist.

**Step 3: Write the minimal implementation**

Create `app/src/components/ContactsPanel.jsx`:
```jsx
import { useState, useEffect } from 'react'
import {
  searchUsersByUsername,
  sendContactRequest,
  listContacts,
  acceptContact,
  declineContact,
} from '../lib/contactsApi'

export default function ContactsPanel({ currentUserId }) {
  const [query, setQuery] = useState('')
  const [results, setResults] = useState([])
  const [contacts, setContacts] = useState([])

  const refreshContacts = () => listContacts(currentUserId).then(setContacts)

  useEffect(() => {
    refreshContacts()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentUserId])

  const handleSearch = async () => {
    setResults(await searchUsersByUsername(query))
  }

  const handleAdd = async (addresseeId) => {
    await sendContactRequest({ requesterId: currentUserId, addresseeId })
  }

  const handleAccept = async (contactId) => {
    await acceptContact(contactId)
    refreshContacts()
  }

  const handleDecline = async (contactId) => {
    await declineContact(contactId)
    refreshContacts()
  }

  const incoming = contacts.filter((c) => c.addressee_id === currentUserId && c.status === 'pending')
  const accepted = contacts.filter((c) => c.status === 'accepted')

  return (
    <div className="p-4 border-t border-gray-200 flex flex-col gap-4">
      <div>
        <div className="flex gap-2">
          <input
            type="text"
            placeholder="Search by username"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            className="border rounded px-2 py-1 text-sm"
          />
          <button onClick={handleSearch} className="px-2 py-1 text-sm rounded bg-gray-100">
            Search
          </button>
        </div>
        {results.map((user) => (
          <div key={user.id} className="flex items-center justify-between mt-1 text-sm">
            <span>{user.username}</span>
            <button onClick={() => handleAdd(user.id)} className="text-blue-600">
              Add
            </button>
          </div>
        ))}
      </div>

      {incoming.length > 0 && (
        <div>
          <h4 className="text-sm font-semibold">Pending requests</h4>
          {incoming.map((c) => (
            <div key={c.id} className="flex items-center justify-between text-sm">
              <span>{c.requester_id}</span>
              <div className="flex gap-2">
                <button onClick={() => handleAccept(c.id)} className="text-green-600">
                  Accept
                </button>
                <button onClick={() => handleDecline(c.id)} className="text-red-600">
                  Decline
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      <div>
        <h4 className="text-sm font-semibold">Contacts</h4>
        {accepted.length === 0 && <p className="text-sm text-gray-500">No contacts yet.</p>}
      </div>
    </div>
  )
}
```

**Step 4: Run test to verify it passes**

Run: `npm test -- ContactsPanel`
Expected: PASS (3 tests)

**Step 5: Update AddEntryForm to use real contacts instead of mock `contacts.js`**

`app/src/components/AddEntryForm.jsx` currently does `import { contacts } from '../data/contacts'` (deleted in Task 7) and renders `contacts.map(...)` for the "Share with" picker. Change it to accept a `contacts` prop instead (list of `{ id, username }`), passed in by whatever renders `AddEntryForm` (this keeps the form itself simple and testable without mocking Supabase — it already worked this way for the mock data, just now the list comes from a prop instead of a static import):

Replace `import { contacts } from '../data/contacts'` with removing that import, and change the function signature to `export default function AddEntryForm({ onSubmit, onCancel, contacts })`. Change the option rendering to use `c.username` instead of `c.name` (the mock data used `name`; profiles use `username`):
```jsx
{contacts.map((c) => (
  <option key={c.id} value={c.id}>{c.username}</option>
))}
```

Update `app/src/components/AddEntryForm.test.jsx`: every `render(<AddEntryForm onSubmit={...} onCancel={...} />)` call needs a `contacts={[{ id: 'friend-1', username: 'jordan' }]}` prop added so the "shows a contact picker" test still has something to render and select. Update the assertion in that test from checking a name like `'Jordan Ellis'` (if present) to `'jordan'`.

**Step 6: Run tests to verify they pass**

Run: `npm test -- AddEntryForm`
Expected: PASS

**Step 7: Commit**

```bash
git add app/src/components/ContactsPanel.jsx app/src/components/ContactsPanel.test.jsx app/src/components/AddEntryForm.jsx app/src/components/AddEntryForm.test.jsx
git commit -m "Add ContactsPanel; wire AddEntryForm to real contacts instead of mock data"
```

---

## Task 10: Routing and final App.jsx wiring

**Files:**
- Modify: `app/src/App.jsx`
- Modify: `app/src/App.test.jsx`
- Create: `app/src/components/ProtectedRoute.jsx`
- Create: `app/src/pages/TimelinePage.jsx`

**Step 1: Create a ProtectedRoute wrapper**

Create `app/src/components/ProtectedRoute.jsx`:
```jsx
import { Navigate } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'

export default function ProtectedRoute({ children }) {
  const { session, loading } = useAuth()
  if (loading) return null
  if (!session) return <Navigate to="/login" replace />
  return children
}
```

**Step 2: Create a TimelinePage that resolves which profile to show**

Create `app/src/pages/TimelinePage.jsx`:
```jsx
import { useState } from 'react'
import { useParams } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import { TimelineProvider, useTimeline } from '../context/TimelineContext'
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
// needed when implementing this task.

function TimelineShell({ ownerId, isOwnTimeline, contacts }) {
  const { addEntry } = useTimeline()
  const [selectedEntry, setSelectedEntry] = useState(null)
  const [showAddForm, setShowAddForm] = useState(false)

  return (
    <div className="min-h-screen bg-gray-50">
      {isOwnTimeline && <Header onAddEntry={() => setShowAddForm(true)} />}
      <TimelineView onSelectEntry={setSelectedEntry} isOwnTimeline={isOwnTimeline} />
      {isOwnTimeline && <ContactsPanel currentUserId={ownerId} />}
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
            await addEntry(entry)
            setShowAddForm(false)
          }}
          onCancel={() => setShowAddForm(false)}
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
  // add this lookup — see note above).
  const ownerId = session.user.id

  return (
    <TimelineProvider ownerId={ownerId}>
      <TimelineShell ownerId={ownerId} isOwnTimeline={isOwnTimeline} contacts={[]} />
    </TimelineProvider>
  )
}
```

**Step 3: Update App.test.jsx**

Replace `app/src/App.test.jsx` to test routing at a basic level:
```jsx
import { render, screen } from '@testing-library/react'
import { describe, it, expect, vi } from 'vitest'
import App from './App'
import { supabase } from './lib/supabaseClient'

vi.mock('./lib/supabaseClient', () => ({
  supabase: {
    auth: {
      getSession: vi.fn().mockResolvedValue({ data: { session: null } }),
      onAuthStateChange: vi.fn(() => ({ data: { subscription: { unsubscribe: vi.fn() } } })),
    },
    from: vi.fn(),
  },
}))

describe('App', () => {
  it('redirects to login when there is no session', async () => {
    render(<App />)
    expect(await screen.findByText('Log in')).toBeInTheDocument()
  })
})
```

**Step 4: Run test to verify it fails**

Run: `npm test -- App.test`
Expected: FAIL — current `App.jsx` doesn't have routing yet.

**Step 5: Rewrite App.jsx**

```jsx
import { BrowserRouter, Routes, Route } from 'react-router-dom'
import { AuthProvider } from './context/AuthContext'
import ProtectedRoute from './components/ProtectedRoute'
import LoginForm from './components/LoginForm'
import SignupForm from './components/SignupForm'
import TimelinePage from './pages/TimelinePage'

export default function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <Routes>
          <Route path="/login" element={<LoginForm />} />
          <Route path="/signup" element={<SignupForm />} />
          <Route
            path="/"
            element={
              <ProtectedRoute>
                <TimelinePage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/u/:username"
            element={
              <ProtectedRoute>
                <TimelinePage />
              </ProtectedRoute>
            }
          />
        </Routes>
      </BrowserRouter>
    </AuthProvider>
  )
}
```

**Step 6: Run test to verify it passes**

Run: `npm test -- App.test`
Expected: PASS

**Step 7: Run the full suite**

Run: `npm test`
Expected: All tests pass. If any test elsewhere still references removed APIs (old `TimelineProvider` without `ownerId`, old `viewerMode` props, etc.), fix it now — this is the integration point where every earlier task's seams meet.

**Step 8: Commit**

```bash
git add app/src/App.jsx app/src/App.test.jsx app/src/components/ProtectedRoute.jsx app/src/pages/TimelinePage.jsx
git commit -m "Add routing: login/signup/protected timeline routes"
```

---

## Task 11: Resolve /u/:username to a profile id

**Files:**
- Modify: `app/src/lib/contactsApi.js` (or create `app/src/lib/profiles.js` if that separation reads more clearly)
- Test: corresponding test file
- Modify: `app/src/pages/TimelinePage.jsx`

**Step 1: Write the failing test**

Add to (or create) a test file for a `getProfileByUsername(username)` function:
```js
it('getProfileByUsername fetches a single profile by username', async () => {
  const single = vi.fn().mockResolvedValue({ data: { id: 'u2', username: 'bob' }, error: null })
  const eq = vi.fn(() => ({ single }))
  const select = vi.fn(() => ({ eq }))
  supabase.from.mockReturnValue({ select })

  const result = await getProfileByUsername('bob')

  expect(eq).toHaveBeenCalledWith('username', 'bob')
  expect(result).toEqual({ id: 'u2', username: 'bob' })
})
```

**Step 2: Run test to verify it fails**

Run: `npm test -- contactsApi` (or wherever this lives)
Expected: FAIL.

**Step 3: Implement**

```js
export async function getProfileByUsername(username) {
  const { data, error } = await supabase.from('profiles').select('*').eq('username', username).single()
  if (error) throw error
  return data
}
```

**Step 4: Run test to verify it passes**

**Step 5: Wire into TimelinePage**

Update `app/src/pages/TimelinePage.jsx`: when `username` is present (viewing someone else's timeline), call `getProfileByUsername(username)` to resolve `ownerId` before rendering `TimelineProvider` (e.g., load it in a `useEffect`/`useState`, showing a loading state until resolved, and a "user not found" state if the lookup errors).

**Step 6: Run the full suite; manually smoke-test this specific path in Task 12**

**Step 7: Commit**

```bash
git add -A app/src
git commit -m "Resolve /u/:username routes to a real profile id"
```

---

## Task 12: Manual verification with two real accounts

**Step 1: Start the dev server**

Run: `npm run dev` (from `app/`)

**Step 2: Manually verify using two accounts (two separate browser sessions/contexts, e.g. one normal + one incognito, or two Playwright browser contexts):**
- Sign up as user A (choose a username). Confirm you land on your own timeline, empty.
- Sign up as user B in the other session.
- As A, add a private entry, a public entry, and (once B is a contact) a shared entry.
- As A, search for B's username in the Contacts panel, send a request.
- As B, see the pending incoming request, accept it.
- As A, add a "shared" entry with B selected in "Share with".
- As B, navigate to `/u/<A's username>`. Confirm: B sees A's public and shared-with-B entries, but NOT A's private entry.
- As a third check: log out of B, and (without logging in) confirm `/u/<A's username>` redirects to `/login` (protected route working).
- Confirm no entries leak before the contact request was accepted (test the shared entry visibility both before and after accepting, if practical).

**Step 3: Fix any issues found, then commit**

```bash
git add -A
git commit -m "Fixes from two-account manual verification"
```

---

## Task 13: Final whole-branch review and finishing-a-development-branch

Once all tasks above are complete and manually verified, dispatch a final code-quality review across the whole branch (same pattern as the UI-prototype branch's final review), then use the `superpowers:finishing-a-development-branch` skill to merge or otherwise complete the branch.
