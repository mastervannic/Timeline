# Birthdate Onboarding Implementation Plan

> **For Claude:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** After signup, force every user through an unskippable "enter your date of birth" step, then use that date as the real, enforced start of their timeline — a permanent "Born" marker on the timeline itself, and both a UI and a database-level block on any entry dated earlier.

**Architecture:** A new nullable `profiles.birthdate` column plus a Postgres trigger on `entries` are the actual enforcement. `AuthContext` grows to fetch the logged-in user's own profile row (id/username/birthdate) alongside the session. A new `RequireBirthdate` route guard (same shape as the existing `ProtectedRoute`) redirects anywhere logged-in-but-birthdate-less traffic to a new `/welcome` route running a new `BirthdateOnboarding` component. `TimelineView` renders a synthetic, non-editable "Born" entry from whichever profile's timeline is being viewed, and `AddEntryForm`'s date input gets a `min` bound from the owner's birthdate.

**Tech Stack:** React 19, react-router-dom 7, Supabase (Postgres + Auth), Vitest + @testing-library/react, Tailwind v4.

**Design doc:** `docs/plans/2026-08-25-birthdate-onboarding-design.md`

**Test-running note:** this repo's working directory is a Windows network share (UNC path). Vitest's worker processes fail to start over a UNC path — always `cd` to the mapped drive letter first (e.g. `Z:\...\app`), or run tests inside the Docker container (`docker compose exec app npm test -- --run`) where this doesn't apply. Every "Run tests" step below assumes one of those two.

---

### Task 1: Database — `birthdate` column + entries trigger

**Files:**
- Create: `supabase/migrations/002_profiles_birthdate.sql`
- Modify: `supabase/schema.sql`

There's no automated test harness for schema changes in this repo (migration 001 was applied the same way) — verification here is manual, via the Supabase Dashboard SQL Editor.

**Step 1: Write the migration**

```sql
-- supabase/migrations/002_profiles_birthdate.sql
-- Adds birthdate as the defined, enforced start of each user's timeline.
-- Run this once in the Supabase Dashboard SQL Editor.

alter table public.profiles add column birthdate date;

-- A null birthdate means onboarding hasn't completed yet, so no entries
-- are allowed at all until it's set.
create or replace function public.enforce_entry_not_before_birthdate()
returns trigger
language plpgsql
as $$
declare
  owner_birthdate date;
begin
  select birthdate into owner_birthdate from public.profiles where id = new.owner_id;
  if owner_birthdate is null or new.date < owner_birthdate then
    raise exception 'Entry date must be on or after your timeline''s start date (your birthdate)';
  end if;
  return new;
end;
$$;

create trigger entries_not_before_birthdate
  before insert or update on public.entries
  for each row execute function public.enforce_entry_not_before_birthdate();
```

**Step 2: Update `schema.sql` so a fresh install matches**

In `supabase/schema.sql`, change the `profiles` table definition:

```sql
create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  username text unique not null,
  birthdate date,
  created_at timestamptz not null default now()
);
```

And append the same function + trigger from Step 1 at the end of the `-- entries ---` section (after the existing `"others can view shared or public entries"` policy).

**Step 3: Run the migration against the live project**

Paste `supabase/migrations/002_profiles_birthdate.sql`'s contents into the Supabase Dashboard SQL Editor (Project → SQL Editor → New query) and run it.

**Step 4: Manually verify**

In the same SQL Editor, run:
```sql
select column_name from information_schema.columns where table_name = 'profiles';
```
Expected: `birthdate` appears in the list.

Then, using a real existing `profiles.id` from your project with a `birthdate` set to e.g. `2000-01-01`, try:
```sql
insert into public.entries (owner_id, date, title) values ('<that id>', '1999-01-01', 'should fail');
```
Expected: raises the `Entry date must be on or after...` exception, and no row is inserted.

**Step 5: Commit**

```bash
git add supabase/migrations/002_profiles_birthdate.sql supabase/schema.sql
git commit -m "Add birthdate column and entries-not-before-birthdate trigger"
```

---

### Task 2: `getProfileByUsername` — also fetch `birthdate`

**Files:**
- Modify: `app/src/lib/contactsApi.js:41-45`
- Test: `app/src/lib/contactsApi.test.js:76-86`

**Step 1: Update the test first**

Replace the existing `getProfileByUsername` test in `contactsApi.test.js`:

```js
  it('getProfileByUsername fetches a single profile by username, including birthdate', async () => {
    const single = vi.fn().mockResolvedValue({ data: { id: 'u2', username: 'bob', birthdate: '1994-03-12' }, error: null })
    const eq = vi.fn(() => ({ single }))
    const select = vi.fn(() => ({ eq }))
    supabase.from.mockReturnValue({ select })

    const result = await getProfileByUsername('bob')

    expect(select).toHaveBeenCalledWith('id, username, birthdate')
    expect(eq).toHaveBeenCalledWith('username', 'bob')
    expect(result).toEqual({ id: 'u2', username: 'bob', birthdate: '1994-03-12' })
  })
```

**Step 2: Run it, confirm it fails**

```bash
cd Z:\...\app  # or wherever this repo is mapped
npx vitest run src/lib/contactsApi.test.js
```
Expected: FAIL — `select` was called with `'id'`, not `'id, username, birthdate'`.

**Step 3: Implement**

In `contactsApi.js`, change:
```js
export async function getProfileByUsername(username) {
  const { data, error } = await supabase.from('profiles').select('id').eq('username', username).single()
  if (error) throw error
  return data
}
```
to:
```js
export async function getProfileByUsername(username) {
  const { data, error } = await supabase.from('profiles').select('id, username, birthdate').eq('username', username).single()
  if (error) throw error
  return data
}
```

**Step 4: Run tests, confirm pass**

```bash
npx vitest run src/lib/contactsApi.test.js
```
Expected: PASS (all tests in the file).

**Step 5: Commit**

```bash
git add app/src/lib/contactsApi.js app/src/lib/contactsApi.test.js
git commit -m "Fetch birthdate alongside username when resolving a profile"
```

---

### Task 3: `setBirthdate` helper

**Files:**
- Modify: `app/src/lib/auth.js`
- Test: `app/src/lib/auth.test.js`

**Step 1: Write the failing test**

Append to `auth.test.js`:

```js
import { signUp, logIn, logOut, setBirthdate } from './auth'

// ...(existing imports/mocks unchanged)...

describe('setBirthdate', () => {
  it('updates the birthdate on the profile row', async () => {
    const eq = vi.fn().mockResolvedValue({ error: null })
    const update = vi.fn(() => ({ eq }))
    supabase.from.mockReturnValue({ update })

    const result = await setBirthdate({ userId: 'user-1', birthdate: '1994-03-12' })

    expect(supabase.from).toHaveBeenCalledWith('profiles')
    expect(update).toHaveBeenCalledWith({ birthdate: '1994-03-12' })
    expect(eq).toHaveBeenCalledWith('id', 'user-1')
    expect(result.error).toBeNull()
  })

  it('returns the error if the update fails', async () => {
    const eq = vi.fn().mockResolvedValue({ error: { message: 'DB down' } })
    supabase.from.mockReturnValue({ update: vi.fn(() => ({ eq })) })

    const result = await setBirthdate({ userId: 'user-1', birthdate: '1994-03-12' })

    expect(result.error.message).toBe('DB down')
  })
})
```

**Step 2: Run it, confirm it fails**

```bash
npx vitest run src/lib/auth.test.js
```
Expected: FAIL — `setBirthdate` is not exported.

**Step 3: Implement**

Append to `auth.js`:

```js
export async function setBirthdate({ userId, birthdate }) {
  const { error } = await supabase.from('profiles').update({ birthdate }).eq('id', userId)
  return { error }
}
```

**Step 4: Run tests, confirm pass**

```bash
npx vitest run src/lib/auth.test.js
```
Expected: PASS.

**Step 5: Commit**

```bash
git add app/src/lib/auth.js app/src/lib/auth.test.js
git commit -m "Add setBirthdate helper"
```

---

### Task 4: `AuthContext` — fetch the logged-in user's own profile

**Files:**
- Modify: `app/src/context/AuthContext.jsx`
- Test: `app/src/context/AuthContext.test.jsx`

**Step 1: Update the mock and write the failing tests**

Replace the `vi.mock('../lib/supabaseClient', ...)` block at the top of `AuthContext.test.jsx` with one that also supports a profile-select chain:

```jsx
vi.mock('../lib/supabaseClient', () => ({
  supabase: {
    auth: {
      getSession: vi.fn(),
      onAuthStateChange: vi.fn(() => ({ data: { subscription: { unsubscribe: vi.fn() } } })),
    },
    from: vi.fn(() => ({
      select: vi.fn(() => ({
        eq: vi.fn(() => ({
          single: vi.fn().mockResolvedValue({ data: null, error: null }),
        })),
      })),
    })),
  },
}))
```

Update `TestConsumer` to also show profile state:

```jsx
function TestConsumer() {
  const { session, loading, profile, profileLoading } = useAuth()
  if (loading) return <div>loading</div>
  if (session && profileLoading) return <div>loading profile</div>
  return (
    <div>
      {session ? `logged in as ${session.user.id}` : 'logged out'}
      {session && <div>birthdate: {profile?.birthdate ?? 'none'}</div>}
    </div>
  )
}
```

Add new tests (existing four tests stay as-is other than seeing the extra `birthdate: none` line, which their `getByText('logged in as ...')` assertions don't touch):

```jsx
  it('fetches and exposes the profile once a session exists', async () => {
    supabase.auth.getSession.mockResolvedValue({ data: { session: { user: { id: 'user-1' } } } })
    const single = vi.fn().mockResolvedValue({ data: { id: 'user-1', username: 'alice', birthdate: '1994-03-12' }, error: null })
    supabase.from.mockReturnValue({ select: vi.fn(() => ({ eq: vi.fn(() => ({ single })) })) })

    render(
      <AuthProvider>
        <TestConsumer />
      </AuthProvider>
    )

    await waitFor(() => expect(screen.getByText('birthdate: 1994-03-12')).toBeInTheDocument())
  })

  it('does not fetch a profile when there is no session', async () => {
    supabase.auth.getSession.mockResolvedValue({ data: { session: null } })

    render(
      <AuthProvider>
        <TestConsumer />
      </AuthProvider>
    )

    await waitFor(() => expect(screen.getByText('logged out')).toBeInTheDocument())
    expect(supabase.from).not.toHaveBeenCalled()
  })
```

**Step 2: Run it, confirm it fails**

```bash
npx vitest run src/context/AuthContext.test.jsx
```
Expected: FAIL — `useAuth()` doesn't yet return `profile`/`profileLoading`.

**Step 3: Implement**

Replace `AuthContext.jsx` with:

```jsx
import { createContext, useContext, useEffect, useState, useCallback } from 'react'
import { supabase } from '../lib/supabaseClient'

// `loading` is true until the first getSession() resolves (or fails);
// consumers (e.g. ProtectedRoute) must not gate on `session` before
// `loading` is false, or a logged-in user can briefly appear logged out.
// Same discipline applies to `profileLoading` vs `profile`, one level down.
const AuthContext = createContext(null)

export function AuthProvider({ children }) {
  const [session, setSession] = useState(null)
  const [loading, setLoading] = useState(true)
  const [profile, setProfile] = useState(null)
  const [profileLoading, setProfileLoading] = useState(true)

  const fetchProfile = useCallback(async (userId) => {
    const { data, error } = await supabase
      .from('profiles')
      .select('id, username, birthdate')
      .eq('id', userId)
      .single()
    if (!error) setProfile(data)
    setProfileLoading(false)
  }, [])

  useEffect(() => {
    supabase.auth
      .getSession()
      .then(({ data }) => {
        setSession(data.session)
      })
      .catch(() => {
        // Leave session as logged-out rather than hanging on loading forever.
      })
      .finally(() => setLoading(false))

    const { data: listener } = supabase.auth.onAuthStateChange((_event, newSession) => {
      setSession(newSession)
    })

    return () => listener.subscription.unsubscribe()
  }, [])

  useEffect(() => {
    if (loading) return
    if (!session?.user?.id) {
      setProfile(null)
      setProfileLoading(false)
      return
    }
    setProfileLoading(true)
    fetchProfile(session.user.id)
  }, [session, loading, fetchProfile])

  const refreshProfile = useCallback(() => {
    if (session?.user?.id) return fetchProfile(session.user.id)
  }, [session, fetchProfile])

  return (
    <AuthContext.Provider value={{ session, loading, profile, profileLoading, refreshProfile }}>
      {children}
    </AuthContext.Provider>
  )
}

export function useAuth() {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth must be used within an AuthProvider')
  return ctx
}
```

**Step 4: Run tests, confirm pass**

```bash
npx vitest run src/context/AuthContext.test.jsx
```
Expected: PASS (all tests, old and new).

**Step 5: Commit**

```bash
git add app/src/context/AuthContext.jsx app/src/context/AuthContext.test.jsx
git commit -m "Fetch the logged-in user's own profile in AuthContext"
```

---

### Task 5: `RequireBirthdate` route guard

**Files:**
- Create: `app/src/components/RequireBirthdate.jsx`
- Test: `app/src/components/RequireBirthdate.test.jsx`

**Step 1: Write the failing test**

```jsx
// app/src/components/RequireBirthdate.test.jsx
import { render, screen } from '@testing-library/react'
import { MemoryRouter, Routes, Route } from 'react-router-dom'
import { describe, it, expect, vi } from 'vitest'
import RequireBirthdate from './RequireBirthdate'
import { useAuth } from '../context/AuthContext'

vi.mock('../context/AuthContext', () => ({
  useAuth: vi.fn(),
}))

function renderWithGuard(initialPath) {
  return render(
    <MemoryRouter initialEntries={[initialPath]}>
      <Routes>
        <Route path="/welcome" element={<div>welcome screen</div>} />
        <Route path="/" element={<RequireBirthdate><div>the timeline</div></RequireBirthdate>} />
      </Routes>
    </MemoryRouter>
  )
}

describe('RequireBirthdate', () => {
  it('renders nothing while the profile is loading', () => {
    useAuth.mockReturnValue({ profile: null, profileLoading: true })
    const { container } = renderWithGuard('/')
    expect(container).toBeEmptyDOMElement()
  })

  it('redirects to /welcome when the profile has no birthdate', () => {
    useAuth.mockReturnValue({ profile: { id: 'u1', birthdate: null }, profileLoading: false })
    renderWithGuard('/')
    expect(screen.getByText('welcome screen')).toBeInTheDocument()
  })

  it('renders children when the profile has a birthdate', () => {
    useAuth.mockReturnValue({ profile: { id: 'u1', birthdate: '1994-03-12' }, profileLoading: false })
    renderWithGuard('/')
    expect(screen.getByText('the timeline')).toBeInTheDocument()
  })
})
```

**Step 2: Run it, confirm it fails**

```bash
npx vitest run src/components/RequireBirthdate.test.jsx
```
Expected: FAIL — module doesn't exist.

**Step 3: Implement**

```jsx
// app/src/components/RequireBirthdate.jsx
import { Navigate } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'

export default function RequireBirthdate({ children }) {
  const { profile, profileLoading } = useAuth()
  if (profileLoading) return null
  if (!profile?.birthdate) return <Navigate to="/welcome" replace />
  return children
}
```

**Step 4: Run tests, confirm pass**

```bash
npx vitest run src/components/RequireBirthdate.test.jsx
```
Expected: PASS.

**Step 5: Commit**

```bash
git add app/src/components/RequireBirthdate.jsx app/src/components/RequireBirthdate.test.jsx
git commit -m "Add RequireBirthdate route guard"
```

---

### Task 6: `BirthdateOnboarding` component

**Files:**
- Create: `app/src/components/BirthdateOnboarding.jsx`
- Test: `app/src/components/BirthdateOnboarding.test.jsx`
- Modify: `app/src/index.css` (celebration keyframes)

**Step 1: Write the failing test**

```jsx
// app/src/components/BirthdateOnboarding.test.jsx
import { render, screen, fireEvent, waitFor } from '@testing-library/react'
import { MemoryRouter, Routes, Route } from 'react-router-dom'
import { describe, it, expect, vi } from 'vitest'
import BirthdateOnboarding from './BirthdateOnboarding'
import { useAuth } from '../context/AuthContext'
import { setBirthdate } from '../lib/auth'

vi.mock('../context/AuthContext', () => ({
  useAuth: vi.fn(),
}))
vi.mock('../lib/auth', () => ({
  setBirthdate: vi.fn(),
}))

function renderPage() {
  return render(
    <MemoryRouter initialEntries={['/welcome']}>
      <Routes>
        <Route path="/welcome" element={<BirthdateOnboarding />} />
        <Route path="/" element={<div>the timeline</div>} />
      </Routes>
    </MemoryRouter>
  )
}

describe('BirthdateOnboarding', () => {
  it('submits the entered date and shows a success state, then navigates home', async () => {
    const refreshProfile = vi.fn().mockResolvedValue()
    useAuth.mockReturnValue({ session: { user: { id: 'user-1' } }, refreshProfile })
    setBirthdate.mockResolvedValue({ error: null })

    renderPage()
    fireEvent.change(screen.getByLabelText('Date of birth'), { target: { value: '1994-03-12' } })
    fireEvent.click(screen.getByText('Start my timeline'))

    await waitFor(() => expect(setBirthdate).toHaveBeenCalledWith({ userId: 'user-1', birthdate: '1994-03-12' }))
    await waitFor(() => expect(refreshProfile).toHaveBeenCalled())
    expect(await screen.findByRole('status')).toBeInTheDocument()

    fireEvent.animationEnd(screen.getByRole('status'))
    await waitFor(() => expect(screen.getByText('the timeline')).toBeInTheDocument())
  })

  it('shows an error and stays on the page if saving fails', async () => {
    useAuth.mockReturnValue({ session: { user: { id: 'user-1' } }, refreshProfile: vi.fn() })
    setBirthdate.mockResolvedValue({ error: { message: 'DB down' } })

    renderPage()
    fireEvent.change(screen.getByLabelText('Date of birth'), { target: { value: '1994-03-12' } })
    fireEvent.click(screen.getByText('Start my timeline'))

    await waitFor(() => expect(screen.getByText('DB down')).toBeInTheDocument())
    expect(screen.getByLabelText('Date of birth')).toBeInTheDocument()
    expect(screen.queryByRole('status')).not.toBeInTheDocument()
  })
})
```

**Step 2: Run it, confirm it fails**

```bash
npx vitest run src/components/BirthdateOnboarding.test.jsx
```
Expected: FAIL — module doesn't exist.

**Step 3: Implement**

```jsx
// app/src/components/BirthdateOnboarding.jsx
import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import { setBirthdate } from '../lib/auth'

export default function BirthdateOnboarding() {
  const { session, refreshProfile } = useAuth()
  const [birthdate, setBirthdateValue] = useState('')
  const [error, setError] = useState(null)
  const [celebrating, setCelebrating] = useState(false)
  const navigate = useNavigate()

  const handleSubmit = async (e) => {
    e.preventDefault()
    setError(null)
    const { error } = await setBirthdate({ userId: session.user.id, birthdate })
    if (error) {
      setError(error.message)
      return
    }
    await refreshProfile()
    setCelebrating(true)
  }

  if (celebrating) {
    return (
      <div className="max-w-sm mx-auto mt-16 p-6 bg-surface border border-border rounded-lg flex flex-col items-center gap-2 py-10">
        <span
          role="status"
          className="text-4xl animate-birth"
          onAnimationEnd={() => navigate('/')}
          aria-label="Your timeline begins"
        >
          🎉
        </span>
        <p className="text-sm font-semibold text-text">Your timeline begins!</p>
      </div>
    )
  }

  return (
    <form onSubmit={handleSubmit} className="max-w-sm mx-auto mt-16 flex flex-col gap-3 p-6 bg-surface border border-border rounded-lg">
      <h2 className="text-lg font-semibold text-text">Please enter your date of birth to start your timeline</h2>
      {error && <p role="alert" className="text-sm text-danger">{error}</p>}
      <label className="flex flex-col text-sm text-text-secondary font-medium">
        Date of birth
        <input
          type="date"
          aria-label="Date of birth"
          value={birthdate}
          onChange={(e) => setBirthdateValue(e.target.value)}
          max={new Date().toISOString().slice(0, 10)}
          required
          className="mt-1 border border-border-strong rounded px-2 py-1 bg-surface text-text"
        />
      </label>
      <button type="submit" className="px-3 py-1 rounded bg-accent hover:bg-accent-hover text-accent-contrast font-semibold">
        Start my timeline
      </button>
    </form>
  )
}
```

Append to `app/src/index.css`:

```css
@keyframes birth-pop {
  0% { transform: scale(0.5); opacity: 0; }
  60% { transform: scale(1.15); opacity: 1; }
  100% { transform: scale(1); opacity: 1; }
}

.animate-birth {
  display: inline-block;
  animation: birth-pop 0.6s ease-out;
}
```

**Step 4: Run tests, confirm pass**

```bash
npx vitest run src/components/BirthdateOnboarding.test.jsx
```
Expected: PASS.

**Step 5: Commit**

```bash
git add app/src/components/BirthdateOnboarding.jsx app/src/components/BirthdateOnboarding.test.jsx app/src/index.css
git commit -m "Add BirthdateOnboarding screen with success animation"
```

---

### Task 7: Wire `/welcome` and the guard into `App.jsx`

**Files:**
- Modify: `app/src/App.jsx`
- Test: `app/src/App.test.jsx`

**Step 1: Write the new failing test**

Add to `App.test.jsx` (existing test and mock stay; extend the mock's `from` so a session path doesn't crash, and add a case exercising the redirect):

```jsx
vi.mock('./lib/supabaseClient', () => ({
  supabase: {
    auth: {
      getSession: vi.fn().mockResolvedValue({ data: { session: null } }),
      onAuthStateChange: vi.fn(() => ({ data: { subscription: { unsubscribe: vi.fn() } } })),
    },
    from: vi.fn(() => ({
      select: vi.fn(() => ({
        eq: vi.fn(() => ({
          single: vi.fn().mockResolvedValue({ data: null, error: null }),
        })),
      })),
    })),
  },
}))
```

```jsx
  it('redirects to /welcome when logged in with no birthdate set', async () => {
    supabase.auth.getSession.mockResolvedValue({ data: { session: { user: { id: 'user-1' } } } })
    supabase.from.mockReturnValue({
      select: vi.fn(() => ({
        eq: vi.fn(() => ({
          single: vi.fn().mockResolvedValue({ data: { id: 'user-1', username: 'alice', birthdate: null }, error: null }),
        })),
      })),
    })

    render(<App />)

    expect(await screen.findByText('Please enter your date of birth to start your timeline')).toBeInTheDocument()
  })
```

**Step 2: Run it, confirm it fails**

```bash
npx vitest run src/App.test.jsx
```
Expected: FAIL — `/welcome` route and guard don't exist yet, so the user lands on the (currently unguarded) timeline instead.

**Step 3: Implement**

```jsx
// app/src/App.jsx
import { BrowserRouter, Routes, Route } from 'react-router-dom'
import { AuthProvider } from './context/AuthContext'
import ProtectedRoute from './components/ProtectedRoute'
import RequireBirthdate from './components/RequireBirthdate'
import LoginForm from './components/LoginForm'
import SignupForm from './components/SignupForm'
import BirthdateOnboarding from './components/BirthdateOnboarding'
import TimelinePage from './pages/TimelinePage'

export default function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <Routes>
          <Route path="/login" element={<LoginForm />} />
          <Route path="/signup" element={<SignupForm />} />
          <Route
            path="/welcome"
            element={
              <ProtectedRoute>
                <BirthdateOnboarding />
              </ProtectedRoute>
            }
          />
          <Route
            path="/"
            element={
              <ProtectedRoute>
                <RequireBirthdate>
                  <TimelinePage />
                </RequireBirthdate>
              </ProtectedRoute>
            }
          />
          <Route
            path="/u/:username"
            element={
              <ProtectedRoute>
                <RequireBirthdate>
                  <TimelinePage />
                </RequireBirthdate>
              </ProtectedRoute>
            }
          />
        </Routes>
      </BrowserRouter>
    </AuthProvider>
  )
}
```

**Step 4: Run tests, confirm pass**

```bash
npx vitest run src/App.test.jsx
```
Expected: PASS (both the original redirect-to-login test and the new redirect-to-welcome test).

**Step 5: Commit**

```bash
git add app/src/App.jsx app/src/App.test.jsx
git commit -m "Gate the timeline behind RequireBirthdate, add /welcome route"
```

---

### Task 8: Thread `birthdate` through `TimelinePage` → `TimelineShell`

**Files:**
- Modify: `app/src/pages/TimelinePage.jsx`

No new test file for this task — it's pure plumbing, covered end-to-end by Task 9's TimelineView tests and Task 10's AddEntryForm tests once wired. (If you want a belt-and-braces integration check, see the optional step at the end of Task 9.)

**Step 1: Implement**

In `TimelinePage.jsx`:

1. Rename the destructured `useAuth()` profile to avoid clashing with the existing local `profileLoading`/`profileNotFound` state (which tracks the *viewed* profile's lookup, a different concern from the logged-in user's own profile):

```jsx
const { session, profile: authProfile } = useAuth()
```

2. Add a `viewedBirthdate` state, initialized for the own-timeline case and updated for both cases:

```jsx
const [viewedBirthdate, setViewedBirthdate] = useState(isOwnTimeline ? (authProfile?.birthdate ?? null) : null)

useEffect(() => {
  if (isOwnTimeline) setViewedBirthdate(authProfile?.birthdate ?? null)
}, [isOwnTimeline, authProfile])
```

3. In the existing `getProfileByUsername` effect, also capture birthdate:

```jsx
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
```

4. Pass it down to `TimelineShell`:

```jsx
  return (
    <TimelineProvider ownerId={ownerId}>
      <TimelineShell ownerId={ownerId} isOwnTimeline={isOwnTimeline} contacts={acceptedContacts} birthdate={viewedBirthdate} />
    </TimelineProvider>
  )
```

5. In `TimelineShell`, accept and forward the new prop:

```jsx
function TimelineShell({ ownerId, isOwnTimeline, contacts, birthdate }) {
  ...
      <TimelineView
        onSelectEntry={setSelectedEntry}
        isOwnTimeline={isOwnTimeline}
        onAddEntry={() => setShowAddForm(true)}
        birthdate={birthdate}
      />
  ...
      {showAddForm && (
        <AddEntryForm
          contacts={contacts}
          minDate={birthdate}
          onSubmit={...}
          onCancel={...}
          submitError={addEntryError}
        />
      )}
```

**Step 2: Run the existing TimelinePage test suite to confirm nothing broke**

```bash
npx vitest run src/pages/TimelinePage.test.jsx
```
Expected: PASS — these tests mock `useAuth` without a `profile` field, so `authProfile` is `undefined` and `viewedBirthdate` resolves to `null` throughout; existing behavior is unaffected.

**Step 3: Commit**

```bash
git add app/src/pages/TimelinePage.jsx
git commit -m "Thread the viewed profile's birthdate down to TimelineView and AddEntryForm"
```

---

### Task 9: `TimelineView` — permanent "Born" marker

**Files:**
- Modify: `app/src/components/TimelineView.jsx`
- Test: `app/src/components/TimelineView.test.jsx`

**Step 1: Write the failing tests**

Add to `TimelineView.test.jsx`:

```jsx
  it('renders a Born marker first when a birthdate is provided, even with no entries', async () => {
    mockEntriesResponse([])

    render(
      <TimelineProvider ownerId="owner-1">
        <TimelineView onSelectEntry={() => {}} isOwnTimeline={true} onAddEntry={() => {}} birthdate="1994-03-12" />
      </TimelineProvider>
    )

    expect(await screen.findByTestId('born-marker')).toHaveTextContent('Born')
    expect(screen.getByTestId('born-marker')).toHaveTextContent('1994')
  })

  it('renders the Born marker before real entries, without a duplicate year header for a matching year', async () => {
    mockEntriesResponse([entry('seed-1', '1994-06-01', 'First real entry')])

    render(
      <TimelineProvider ownerId="owner-1">
        <TimelineView onSelectEntry={() => {}} isOwnTimeline={true} birthdate="1994-03-12" />
      </TimelineProvider>
    )

    await waitFor(() => expect(screen.getAllByTestId('entry-title')).toHaveLength(1))
    expect(screen.getAllByText('1994')).toHaveLength(1)
    const marker = screen.getByTestId('born-marker')
    const firstEntry = screen.getByTestId('entry-title')
    expect(marker.compareDocumentPosition(firstEntry) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
  })

  it('renders no Born marker when birthdate is not provided (existing behavior)', async () => {
    mockEntriesResponse([])

    render(
      <TimelineProvider ownerId="owner-1">
        <TimelineView onSelectEntry={() => {}} isOwnTimeline={true} onAddEntry={() => {}} />
      </TimelineProvider>
    )

    await screen.findByText('Your timeline starts here')
    expect(screen.queryByTestId('born-marker')).not.toBeInTheDocument()
  })
```

**Step 2: Run it, confirm it fails**

```bash
npx vitest run src/components/TimelineView.test.jsx
```
Expected: FAIL — no `born-marker` testid exists yet.

**Step 3: Implement**

Replace `TimelineView.jsx` with:

```jsx
import { useTimeline } from '../context/TimelineContext'
import EntryCard from './EntryCard'

function formatBirthdate(birthdate) {
  return new Date(`${birthdate}T00:00:00`).toLocaleDateString(undefined, {
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  })
}

function BornMarker({ birthdate }) {
  return (
    <div>
      <div className="text-xs font-bold text-text-tertiary mt-4 mb-2 relative">{birthdate.slice(0, 4)}</div>
      <div className="relative flex items-center">
        <span className="absolute -left-7 w-2.5 h-2.5 rounded-full bg-accent ring-2 ring-bg" aria-hidden="true" />
        <div data-testid="born-marker" className="flex-1 bg-surface border border-border rounded-lg px-3 py-2">
          <p className="text-sm font-semibold text-text">Born {formatBirthdate(birthdate)}</p>
        </div>
      </div>
    </div>
  )
}

// `entries` comes from TimelineContext's Supabase query
// (`.eq('owner_id', ownerId).order('date', ...)`), so visibility filtering
// is now enforced server-side by Postgres Row Level Security rather than
// client-side here: viewing your own timeline (RLS lets the owner see all
// of their own rows) returns every entry regardless of `visibility`, which
// is correct — you should see your own private entries. Viewing someone
// else's timeline relies on RLS to only return rows they're allowed to
// see. The query already orders by date, so the sort below is redundant in
// production; it's kept as a cheap defensive fallback in case entries ever
// arrive unsorted (e.g. after a local mutation).
export default function TimelineView({ onSelectEntry, isOwnTimeline, onAddEntry, birthdate }) {
  const { entries } = useTimeline()
  const sortedEntries = [...entries].sort((a, b) => a.date.localeCompare(b.date))

  // Seeded with the birth year so a real entry from that same year doesn't
  // trigger a second, redundant year header right under the Born marker's own.
  let lastYear = birthdate ? birthdate.slice(0, 4) : null

  if (sortedEntries.length === 0) {
    return (
      <div className="max-w-2xl mx-auto p-4">
        {birthdate && (
          <div className="relative pl-7 mb-4">
            <BornMarker birthdate={birthdate} />
          </div>
        )}
        <div className="text-center py-16">
          {isOwnTimeline ? (
            <>
              <h2 className="text-lg font-semibold text-text mb-1">Your timeline starts here</h2>
              <p className="text-sm text-text-secondary mb-4">
                Add a memory from today, or go back and fill in something from years ago.
              </p>
              <button
                onClick={onAddEntry}
                className="px-3 py-1 rounded bg-accent hover:bg-accent-hover text-accent-contrast text-sm font-semibold"
              >
                + Add your first entry
              </button>
            </>
          ) : (
            <p className="text-sm text-text-secondary">No entries to show.</p>
          )}
        </div>
      </div>
    )
  }

  return (
    <div className="max-w-2xl mx-auto p-4">
      <div className="relative pl-7 flex flex-col gap-3">
        <div className="absolute top-1.5 bottom-1.5 left-1 w-0.5 bg-border" aria-hidden="true" />
        {birthdate && <BornMarker birthdate={birthdate} />}
        {sortedEntries.map((entry) => {
          const year = entry.date.slice(0, 4)
          const showYearMarker = year !== lastYear
          lastYear = year

          return (
            <div key={entry.id}>
              {showYearMarker && (
                <div className="text-xs font-bold text-text-tertiary mt-4 mb-2 relative">{year}</div>
              )}
              <div className="relative flex items-center">
                <span className="absolute -left-7 w-2.5 h-2.5 rounded-full bg-accent ring-2 ring-bg" aria-hidden="true" />
                <EntryCard entry={entry} isOwnTimeline={isOwnTimeline} onSelect={onSelectEntry} />
              </div>
            </div>
          )
        })}
      </div>
    </div>
  )
}
```

**Step 4: Run tests, confirm pass**

```bash
npx vitest run src/components/TimelineView.test.jsx
```
Expected: PASS — all 3 new tests, and all 7 pre-existing tests (none of them pass a `birthdate` prop, so they're unaffected).

**Step 5: Commit**

```bash
git add app/src/components/TimelineView.jsx app/src/components/TimelineView.test.jsx
git commit -m "Render a permanent Born marker at the start of the timeline"
```

---

### Task 10: `AddEntryForm` — enforce `minDate`

**Files:**
- Modify: `app/src/components/AddEntryForm.jsx:56-62`
- Test: `app/src/components/AddEntryForm.test.jsx`

**Step 1: Write the failing test**

Add to `AddEntryForm.test.jsx`:

```jsx
  it('sets the date input min to minDate when provided', () => {
    render(<AddEntryForm onSubmit={() => {}} onCancel={() => {}} contacts={contacts} minDate="1994-03-12" />)
    expect(screen.getByLabelText('Date')).toHaveAttribute('min', '1994-03-12')
  })

  it('leaves the date input unbounded when minDate is not provided', () => {
    render(<AddEntryForm onSubmit={() => {}} onCancel={() => {}} contacts={contacts} />)
    expect(screen.getByLabelText('Date')).not.toHaveAttribute('min')
  })
```

**Step 2: Run it, confirm it fails**

```bash
npx vitest run src/components/AddEntryForm.test.jsx
```
Expected: FAIL — no `min` attribute wired up.

**Step 3: Implement**

In `AddEntryForm.jsx`, update the function signature and the date input:

```jsx
export default function AddEntryForm({ onSubmit, onCancel, contacts, submitError, minDate }) {
```

```jsx
          <input
            type="date"
            aria-label="Date"
            value={date}
            onChange={(e) => setDate(e.target.value)}
            min={minDate || undefined}
            required
            className="flex-1 border border-border-strong rounded px-2 py-1 bg-surface text-text"
          />
```

**Step 4: Run tests, confirm pass**

```bash
npx vitest run src/components/AddEntryForm.test.jsx
```
Expected: PASS.

**Step 5: Commit**

```bash
git add app/src/components/AddEntryForm.jsx app/src/components/AddEntryForm.test.jsx
git commit -m "Bound AddEntryForm's date picker to the owner's birthdate"
```

---

### Task 11: Full verification pass

**Step 1: Run the entire suite**

```bash
cd Z:\...\app  # mapped drive, not the UNC path
npx vitest run
```
Expected: PASS, 0 failures.

**Step 2: Lint**

```bash
npm run lint
```
Expected: only the two pre-existing `only-export-components` warnings (AuthContext, TimelineContext) — no new warnings or errors.

**Step 3: Manual smoke test**

On KITT (`docker compose up --build`, or locally):
1. Sign up a brand-new account.
2. Confirm you land on `/welcome` immediately — not the timeline — and can't navigate around it (try hitting `/` directly in the address bar; you should bounce back to `/welcome`).
3. Enter a birthdate, submit, watch the success animation, confirm it lands you on `/` afterward.
4. Confirm the timeline shows a "Born — [date]" card at the very top.
5. Open "+ Add entry" and confirm the date picker won't let you pick a date before your birthdate.
6. In the Supabase SQL Editor, try inserting an entry dated before that birthdate directly (bypassing the UI) and confirm the trigger still rejects it.

**Step 4: Final commit (only if the smoke test surfaced fixes)**

If everything passes with no changes needed, there's nothing to commit here — Tasks 1–10 already covered it.

---

## Execution Handoff

Once this plan is approved, there are two ways to run it:

1. **Subagent-Driven (this session)** — a fresh subagent per task, with review between tasks, fast iteration.
2. **Parallel Session (separate)** — open a new session in a worktree using the `executing-plans` skill, batch execution with checkpoints.
