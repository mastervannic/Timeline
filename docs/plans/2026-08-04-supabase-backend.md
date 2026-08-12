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

**Step 3: Configure the Email auth provider**

Two separate settings under **Authentication → Providers → Email** are both required — a fresh Supabase project can have either one wrong, and they fail differently (discovered the hard way during Task 12's manual verification against a paused-then-resumed project, where both had reverted):

1. **"Enable Email provider" must be ON.** If it's off, `signUp()`/`signInWithPassword()` fail outright with `{"code":"email_provider_disabled","message":"Email signups are disabled"}` — a 400 from `/auth/v1/signup`, visible in the browser network tab.
2. **"Confirm email" must be OFF**, since this project isn't sending real confirmation emails. If it's on, `signUp()` succeeds (200) but returns no active session, so the very next `profiles` insert fails with a Postgres RLS violation (`new row violates row-level security policy for table "profiles"`, code 42501) — because `auth.uid()` is null without a session. Revisit both settings before any real public launch (email confirmation in particular should almost certainly be re-enabled then).

If email signup errors ever recur, check both toggles before assuming it's a code bug — this exact sequence (provider disabled, then confirm-email re-enabled) is what happened when the project was paused and resumed.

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

> **Amendment (2026-08-05, after Task 4):** Work paused here for a visual design pass — the app had been using plain default Tailwind styling with no real identity, and it was about to compound across three more UI surfaces (LoginForm, SignupForm, ContactsPanel). A design was worked out interactively via an Artifact preview and approved. See `docs/plans/2026-08-04-supabase-backend-design.md` for the full palette/typography spec if useful, and the memory note "project-visual-design" for the decision history. Summary:
>
> - **Palette**: slate neutrals (light) with a single blue accent used for ALL primary actions (Save, Log in, Sign up, Add entry) — replaces the prototype's inconsistent green/blue mix. Semantic colors (green=success, red=danger) stay distinct from the accent.
> - **Dark mode is fully neutral grey** (background `#232326`, surface `#2B2B30`, surface-raised `#33333A`, border `#3E3E44`, border-strong `#4A4A52`) — explicitly NOT blue/navy-tinted, despite the accent being blue. Text/accent/success/danger keep their existing (slightly cool-toned) values in dark mode.
> - **Typography**: Inter via the `@fontsource/inter` npm package (not a CDN link).
> - **Layout/UX**: a timeline rail (vertical line + dot per entry) on the feed; `AddEntryForm` reworked into a quick-capture flow (title+date to save, everything else optional behind "Add details"); `ContactsPanel` is a slide-over drawer, not always-visible; an empty state for new users; accepted contacts link to their timeline.
>
> This amendment inserts a new **Task 4.5** below (design tokens + font setup) before Task 5, and changes the scope of Tasks 6, 9, and 12 as noted in each. Tasks 1-4 above are unaffected (no UI).

---

## Task 4.5: Design system foundation (Tailwind tokens + Inter font)

**Files:**
- Modify: `app/package.json`
- Modify: `app/src/index.css`
- Modify: `app/vite.config.js` (only if a Tailwind theme config file is introduced — check current setup first; Tailwind v4 in this project is configured via `@theme` in CSS, not a `tailwind.config.js`)

**Step 1: Install the font package**

```bash
cd app
npm install @fontsource/inter
```

**Step 2: Define design tokens in `app/src/index.css`**

Read the current `app/src/index.css` first (it's currently just `@import "tailwindcss";`). Replace its contents with:

```css
@import "tailwindcss";
@import "@fontsource/inter/400.css";
@import "@fontsource/inter/500.css";
@import "@fontsource/inter/600.css";
@import "@fontsource/inter/700.css";

@theme {
  --font-sans: "Inter", -apple-system, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif;

  --color-bg: #F8FAFC;
  --color-surface: #FFFFFF;
  --color-surface-raised: #FFFFFF;
  --color-border: #E2E8F0;
  --color-border-strong: #CBD5E1;
  --color-text: #0F172A;
  --color-text-secondary: #64748B;
  --color-text-tertiary: #94A3B8;
  --color-accent: #2F5FDB;
  --color-accent-hover: #24499F;
  --color-accent-contrast: #FFFFFF;
  --color-accent-tint: #EAF0FD;
  --color-success: #16A34A;
  --color-success-tint: #E9F8EE;
  --color-danger: #DC2626;
  --color-danger-tint: #FDECEC;
}

/* NOT @theme here — verified against the installed Tailwind v4.3.3 that a
   second @theme block just overwrites the first unconditionally (last-wins),
   losing the @media scoping. A plain, unlayered :root inside @media
   correctly overrides the @theme-generated @layer theme defaults per CSS
   cascade-layer rules (unlayered always beats layered, regardless of
   source order). */
@media (prefers-color-scheme: dark) {
  :root {
    --color-bg: #232326;
    --color-surface: #2B2B30;
    --color-surface-raised: #33333A;
    --color-border: #3E3E44;
    --color-border-strong: #4A4A52;
    --color-text: #E7ECF5;
    --color-text-secondary: #93A0B8;
    --color-text-tertiary: #6B7893;
    --color-accent: #6C93FF;
    --color-accent-hover: #8CAAFF;
    --color-accent-contrast: #0B1220;
    --color-accent-tint: #242428;
    --color-success: #4ADE80;
    --color-success-tint: #123322;
    --color-danger: #F87171;
    --color-danger-tint: #3A1A1A;
  }
}
```

This makes `bg-bg`, `bg-surface`, `text-text`, `border-border`, `text-accent`, `bg-accent`, etc. available as Tailwind utility classes, automatically swapping values under `prefers-color-scheme: dark` — no `dark:` variant prefix needed on every element. `font-sans` is Tailwind's default sans stack utility, so setting `--font-sans` here makes Inter the default body font everywhere without touching every component.

**IMPORTANT:** Check the current `app/vite.config.js` before touching anything — it has a `server.watch.usePolling` fix (network-share dev server crash workaround, from Task 1 of the UI-prototype plan) and a `test` block (Vitest config). This design-token task only touches `index.css`; it should not require any `vite.config.js` change. If Tailwind v4's `@theme` directive needs anything else configured, verify against the actual installed Tailwind version's docs rather than assuming — don't blindly add a `tailwind.config.js`, since this project's Tailwind v4 setup is CSS-first.

**Step 3: Verify**

There's no unit-testable behavior here (pure CSS/tokens). Verify by running the dev server and confirming the app still renders without errors (existing components will still use their old hardcoded Tailwind colors like `bg-white`/`bg-gray-100` until Task 6 and Task 9 restyle them — that's expected, this task only sets up the tokens, it doesn't apply them everywhere yet).

Run: `npm run dev`, load the page, confirm no console errors, confirm Inter is the rendered font (inspect an element's computed `font-family` in devtools, should list "Inter").

**Step 4: Run the full test suite to confirm nothing broke**

Run: `npm test`
Expected: all existing tests still pass (this task doesn't change any component logic).

**Step 5: Commit**

```bash
git add app/package.json app/package-lock.json app/src/index.css
git commit -m "Add design system tokens and Inter font"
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
    <form onSubmit={handleSubmit} className="max-w-sm mx-auto mt-16 flex flex-col gap-3 p-6 bg-surface border border-border rounded-lg">
      <h2 className="text-lg font-semibold text-text">Log in</h2>
      {error && <p className="text-sm text-danger">{error}</p>}
      <label className="flex flex-col text-sm text-text-secondary font-medium">
        Email
        <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} required
          className="mt-1 border border-border-strong rounded px-2 py-1 bg-surface text-text" />
      </label>
      <label className="flex flex-col text-sm text-text-secondary font-medium">
        Password
        <input type="password" value={password} onChange={(e) => setPassword(e.target.value)} required
          className="mt-1 border border-border-strong rounded px-2 py-1 bg-surface text-text" />
      </label>
      <button type="submit" className="px-3 py-1 rounded bg-accent hover:bg-accent-hover text-accent-contrast font-semibold">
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
    <form onSubmit={handleSubmit} className="max-w-sm mx-auto mt-16 flex flex-col gap-3 p-6 bg-surface border border-border rounded-lg">
      <h2 className="text-lg font-semibold text-text">Sign up</h2>
      {error && <p className="text-sm text-danger">{error}</p>}
      <label className="flex flex-col text-sm text-text-secondary font-medium">
        Username
        <input type="text" value={username} onChange={(e) => setUsername(e.target.value)} required
          className="mt-1 border border-border-strong rounded px-2 py-1 bg-surface text-text" />
      </label>
      <label className="flex flex-col text-sm text-text-secondary font-medium">
        Email
        <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} required
          className="mt-1 border border-border-strong rounded px-2 py-1 bg-surface text-text" />
      </label>
      <label className="flex flex-col text-sm text-text-secondary font-medium">
        Password
        <input type="password" value={password} onChange={(e) => setPassword(e.target.value)} required
          className="mt-1 border border-border-strong rounded px-2 py-1 bg-surface text-text" />
      </label>
      <button type="submit" className="px-3 py-1 rounded bg-accent hover:bg-accent-hover text-accent-contrast font-semibold">
        Sign up
      </button>
    </form>
  )
}
```

Note: `SignupForm`'s "Sign up" button now uses the same blue accent as `LoginForm`'s "Log in" (both are primary actions) — the original plan text used green here, which predates the design pass's decision to use one accent color for all primary actions.

**Step 4: Run tests to verify they pass**

Run: `npm test -- LoginForm SignupForm`
Expected: PASS (4 tests)

**Step 5: Commit**

```bash
git add app/src/components/LoginForm.jsx app/src/components/LoginForm.test.jsx app/src/components/SignupForm.jsx app/src/components/SignupForm.test.jsx
git commit -m "Add LoginForm and SignupForm components"
```

---

## Task 6: Replace viewerMode with isOwnTimeline in EntryCard/EntryDetail/VisibilityBadge; apply design tokens and the timeline rail

The prototype's "View as: Me/Friend/Public" simulation is being removed — viewing another person's timeline is now real navigation (`/u/:username`), and RLS already filters what's returned. The only remaining client-side decision is: **am I looking at my own timeline?** If yes, show visibility badges (so you can see what's private/shared/public at a glance); if no, don't.

> **Amendment:** this task now also applies the design tokens from Task 4.5 to these same files, and adds the timeline rail (vertical line + dot per entry) to `TimelineView`, since it's already touching all the relevant files. See the memory note "project-visual-design" or `docs/plans/2026-08-04-supabase-backend-design.md` for the full rationale; the code below already reflects it.

**Files:**
- Modify: `app/src/components/VisibilityBadge.jsx`
- Modify: `app/src/components/EntryCard.jsx`
- Modify: `app/src/components/EntryDetail.jsx`
- Modify: `app/src/components/VisibilityBadge.test.jsx` (create if it doesn't already exist as a separate file — check first, it may only be tested indirectly via EntryCard/EntryDetail tests)
- Modify: `app/src/components/EntryCard.test.jsx`
- Modify: `app/src/components/EntryDetail.test.jsx`
- Modify: `app/src/components/TimelineView.jsx`

**Step 1: Update the tests first**

In `app/src/components/EntryCard.test.jsx`, replace every `viewerMode="me"` with `isOwnTimeline={true}` and every `viewerMode="friend"` with `isOwnTimeline={false}`. Do the same in `app/src/components/EntryDetail.test.jsx`.

**Step 2: Run tests to verify they fail**

Run: `npm test -- EntryCard EntryDetail`
Expected: FAIL — components don't accept `isOwnTimeline` yet, badge visibility assertions fail.

**Step 3: Update the implementations**

In `app/src/components/VisibilityBadge.jsx`, replace the `VIEWER_MODES` import/check, and apply design tokens in place of the old hardcoded gray classes:
```jsx
import { VISIBILITY_LABELS } from '../lib/visibilityLabels'

export default function VisibilityBadge({ visibility, isOwnTimeline }) {
  if (!isOwnTimeline) return null

  return (
    <span className="text-xs px-2 py-0.5 rounded-full bg-accent-tint text-accent font-semibold">
      {VISIBILITY_LABELS[visibility]}
    </span>
  )
}
```

In `app/src/components/EntryCard.jsx`, change the prop name from `viewerMode` to `isOwnTimeline` (both in the function signature and the `<VisibilityBadge>` call), and apply design tokens in place of the old hardcoded classes:
```jsx
import VisibilityBadge from './VisibilityBadge'

export default function EntryCard({ entry, isOwnTimeline, onSelect }) {
  const thumbnail = entry.media?.[0]

  return (
    <button
      onClick={() => onSelect(entry)}
      className="w-full text-left p-4 rounded-lg border border-border bg-surface hover:border-border-strong hover:shadow-sm transition-colors flex gap-3 items-center"
    >
      {thumbnail && (
        <img src={thumbnail.url} alt={entry.title} className="w-11 h-11 rounded-lg object-cover shrink-0" />
      )}
      <div className="flex-1 min-w-0">
        <div className="flex items-center justify-between gap-2">
          <h3 data-testid="entry-title" className="font-semibold text-text">
            {entry.title}
          </h3>
          <VisibilityBadge visibility={entry.visibility} isOwnTimeline={isOwnTimeline} />
        </div>
        <p className="text-xs text-text-secondary tabular-nums">{entry.date}</p>
      </div>
    </button>
  )
}
```

In `app/src/components/EntryDetail.jsx`, same `viewerMode` → `isOwnTimeline` change, plus tokens:
```jsx
import { useCloseOnEscape } from '../lib/useCloseOnEscape'
import VisibilityBadge from './VisibilityBadge'

export default function EntryDetail({ entry, isOwnTimeline, onClose }) {
  useCloseOnEscape(onClose)
  const image = entry.media?.[0]

  const handleBackdropClick = (event) => {
    if (event.target === event.currentTarget) onClose()
  }

  return (
    <div
      className="fixed inset-0 bg-black/40 flex items-center justify-center p-4"
      onClick={handleBackdropClick}
    >
      <div className="bg-surface rounded-lg max-w-lg w-full p-6">
        <div className="flex justify-between items-start">
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-lg font-semibold text-text">{entry.title}</h2>
              <VisibilityBadge visibility={entry.visibility} isOwnTimeline={isOwnTimeline} />
            </div>
            <p className="text-xs text-text-secondary tabular-nums">{entry.date}</p>
          </div>
          <button onClick={onClose} className="text-text-tertiary hover:text-text-secondary text-sm">
            Close
          </button>
        </div>
        {image && (
          <img src={image.url} alt={entry.title} className="mt-4 w-full rounded-lg object-cover max-h-80" />
        )}
        <p className="mt-4 text-text">{entry.description}</p>
      </div>
    </div>
  )
}
```

**Step 4: Run tests to verify they pass**

Run: `npm test -- EntryCard EntryDetail`
Expected: PASS

**Step 5: Update TimelineView.jsx — new prop name and the timeline rail**

`app/src/components/TimelineView.jsx` currently reads `viewerMode` from `useTimeline()` and passes it to `EntryCard`. Since `TimelineContext` is being rewritten in the next task, leave a placeholder for now: change the prop it receives to `isOwnTimeline` (passed in from a parent, not derived from context). Also add the timeline rail — a vertical line with a dot per entry, connecting them:

```jsx
import { useTimeline } from '../context/TimelineContext'
import EntryCard from './EntryCard'

export default function TimelineView({ onSelectEntry, isOwnTimeline }) {
  const { entries } = useTimeline()

  let lastYear = null

  return (
    <div className="max-w-2xl mx-auto p-4">
      <div className="relative pl-7 flex flex-col gap-3">
        <div className="absolute top-1.5 bottom-1.5 left-[9px] w-0.5 bg-border" aria-hidden="true" />
        {entries.map((entry) => {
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

Note: this already reflects Task 7's `entries` (not `visibleEntries`) shape — if implementing Task 6 before Task 7, `useTimeline()` still only exposes the old `visibleEntries`/`viewerMode` shape at this point, so `TimelineView.jsx` won't fully compile/work correctly until Task 7 lands. Update `app/src/components/TimelineView.test.jsx` to pass `isOwnTimeline` directly as a prop instead of switching a viewer-mode button (that UI is gone), and don't worry about making its `TimelineContext` mocking fully correct yet — Task 7 will revisit this test file's mocking shape entirely. At minimum get it compiling with the new prop name; full correctness lands in Task 7.

**Step 6: Run the full suite**

Run: `npm test`
Expected: Some `TimelineContext`/`TimelineView`/`App` tests may still reference old APIs — that's expected and will be resolved in Task 7. Confirm `EntryCard.test.jsx`, `EntryDetail.test.jsx`, and any standalone `VisibilityBadge` tests pass cleanly.

**Step 7: Commit**

```bash
git add app/src/components/VisibilityBadge.jsx app/src/components/EntryCard.jsx app/src/components/EntryCard.test.jsx app/src/components/EntryDetail.jsx app/src/components/EntryDetail.test.jsx app/src/components/TimelineView.jsx app/src/components/TimelineView.test.jsx
git commit -m "Replace viewerMode simulation with isOwnTimeline prop; apply design tokens and timeline rail"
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

  it('listContacts fetches all contact rows involving the given user, with both usernames embedded', async () => {
    const or = vi.fn().mockResolvedValue({ data: [], error: null })
    const select = vi.fn(() => ({ or }))
    supabase.from.mockReturnValue({ select })

    await listContacts('u1')

    expect(select).toHaveBeenCalledWith(
      'id, status, requester_id, addressee_id, requester:profiles!contacts_requester_id_fkey(username), addressee:profiles!contacts_addressee_id_fkey(username)'
    )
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
    .select(
      'id, status, requester_id, addressee_id, requester:profiles!contacts_requester_id_fkey(username), addressee:profiles!contacts_addressee_id_fkey(username)'
    )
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

**Note on the embedded-username syntax:** `profiles!contacts_requester_id_fkey(username)` relies on PostgREST resolving the foreign key by its Postgres-assigned constraint name. `contacts_requester_id_fkey`/`contacts_addressee_id_fkey` are Postgres's default auto-generated names for inline `references` constraints (pattern: `{table}_{column}_fkey`), matching how `supabase/schema.sql` defines them — but this is worth verifying directly against the live database (Supabase dashboard → Table Editor → contacts → check the actual constraint names, or just try the query against the real Supabase project in Task 12's manual verification) rather than assuming, since a schema migration tool or manual edit could have named them differently.

**Step 5: Commit**

```bash
git add app/src/lib/contactsApi.js app/src/lib/contactsApi.test.js
git commit -m "Add contacts data layer with embedded usernames (search, request, list, accept, decline)"
```

---

## Task 9: ContactsPanel (slide-over drawer); AddEntryForm quick-capture rework; Header update

> **Amendment:** per the design pass, `ContactsPanel` is now a slide-over drawer (hidden until opened via a header button, not always visible), `AddEntryForm` is reworked into a quick-capture flow (title+date to save, everything else optional behind "Add details"), and `Header` needs updating to remove the old viewer-mode switcher (already handled conceptually in Task 6/7 — this is where the actual UI for it goes away) and add the "Contacts" button that opens the drawer. All three use the design tokens from Task 4.5.

**Files:**
- Create: `app/src/components/ContactsPanel.jsx`
- Test: `app/src/components/ContactsPanel.test.jsx`
- Modify: `app/src/components/AddEntryForm.jsx`
- Modify: `app/src/components/AddEntryForm.test.jsx`
- Modify: `app/src/components/Header.jsx`
- Modify: `app/src/components/Header.test.jsx`

**Step 1: Write the failing test**

Create `app/src/components/ContactsPanel.test.jsx`:
```jsx
import { render, screen, fireEvent, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { describe, it, expect, vi } from 'vitest'
import ContactsPanel from './ContactsPanel'
import * as contactsApi from '../lib/contactsApi'

vi.mock('../lib/contactsApi')

function renderPanel(props) {
  return render(
    <MemoryRouter>
      <ContactsPanel currentUserId="u1" isOpen onClose={() => {}} {...props} />
    </MemoryRouter>
  )
}

describe('ContactsPanel', () => {
  it('renders nothing when isOpen is false', () => {
    contactsApi.listContacts.mockResolvedValue([])
    renderPanel({ isOpen: false })
    expect(screen.queryByText('Contacts')).not.toBeInTheDocument()
  })

  it('calls onClose when the close button is clicked', () => {
    contactsApi.listContacts.mockResolvedValue([])
    let closed = false
    renderPanel({ onClose: () => { closed = true } })
    fireEvent.click(screen.getByText('Close'))
    expect(closed).toBe(true)
  })

  it('searches and shows results with an Add button', async () => {
    contactsApi.listContacts.mockResolvedValue([])
    contactsApi.searchUsersByUsername.mockResolvedValue([{ id: 'u2', username: 'bob' }])

    renderPanel()

    fireEvent.change(screen.getByPlaceholderText('Search by username'), { target: { value: 'bob' } })
    fireEvent.click(screen.getByText('Search'))

    await waitFor(() => expect(screen.getByText('bob')).toBeInTheDocument())
    expect(screen.getByText('Add')).toBeInTheDocument()
  })

  it('sends a contact request when Add is clicked', async () => {
    contactsApi.listContacts.mockResolvedValue([])
    contactsApi.searchUsersByUsername.mockResolvedValue([{ id: 'u2', username: 'bob' }])
    contactsApi.sendContactRequest.mockResolvedValue({ error: null })

    renderPanel()
    fireEvent.change(screen.getByPlaceholderText('Search by username'), { target: { value: 'bob' } })
    fireEvent.click(screen.getByText('Search'))
    await waitFor(() => screen.getByText('Add'))
    fireEvent.click(screen.getByText('Add'))

    await waitFor(() => {
      expect(contactsApi.sendContactRequest).toHaveBeenCalledWith({ requesterId: 'u1', addresseeId: 'u2' })
    })
  })

  it('shows a pending incoming request with accept/decline, using the requester username', async () => {
    contactsApi.listContacts.mockResolvedValue([
      {
        id: 'c1',
        status: 'pending',
        requester_id: 'u3',
        addressee_id: 'u1',
        requester: { username: 'charlie' },
        addressee: { username: 'alice' },
      },
    ])

    renderPanel()

    await waitFor(() => expect(screen.getByText('charlie')).toBeInTheDocument())
    expect(screen.getByText('Accept')).toBeInTheDocument()
    expect(screen.getByText('Decline')).toBeInTheDocument()
  })

  it('shows an accepted contact as a link to their timeline', async () => {
    contactsApi.listContacts.mockResolvedValue([
      {
        id: 'c2',
        status: 'accepted',
        requester_id: 'u1',
        addressee_id: 'u4',
        requester: { username: 'alice' },
        addressee: { username: 'jordan_ellis' },
      },
    ])

    renderPanel()

    await waitFor(() => {
      const link = screen.getByText('jordan_ellis')
      expect(link.closest('a')).toHaveAttribute('href', '/u/jordan_ellis')
    })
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

  useCloseOnEscape(onClose)

  const refreshContacts = () => listContacts(currentUserId).then(setContacts)

  useEffect(() => {
    if (isOpen) refreshContacts()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentUserId, isOpen])

  if (!isOpen) return null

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

  const handleBackdropClick = (event) => {
    if (event.target === event.currentTarget) onClose()
  }

  return (
    <div className="fixed inset-0 bg-black/25 z-10" onClick={handleBackdropClick}>
      <div className="absolute top-0 right-0 bottom-0 w-80 bg-surface shadow-lg flex flex-col">
        <div className="flex items-center justify-between p-4 border-b border-border">
          <span className="font-semibold text-text">Contacts</span>
          <button onClick={onClose} className="text-text-tertiary hover:text-text-secondary text-sm">
            Close
          </button>
        </div>

        <div className="p-4 flex flex-col gap-4 overflow-y-auto">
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
```

**Step 4: Run test to verify it passes**

Run: `npm test -- ContactsPanel`
Expected: PASS (7 tests)

**Step 5: Rework AddEntryForm into a quick-capture flow, wired to real contacts**

Replace `app/src/components/AddEntryForm.test.jsx` entirely:
```jsx
import { render, screen, fireEvent } from '@testing-library/react'
import { describe, it, expect } from 'vitest'
import AddEntryForm from './AddEntryForm'

const contacts = [{ id: 'friend-1', username: 'jordan' }]

describe('AddEntryForm', () => {
  it('calls onSubmit with a minimal entry when only title and date are filled', () => {
    let submitted = null
    render(<AddEntryForm onSubmit={(entry) => { submitted = entry }} onCancel={() => {}} contacts={contacts} />)

    fireEvent.change(screen.getByLabelText('Title'), { target: { value: 'My memory' } })
    fireEvent.change(screen.getByLabelText('Date'), { target: { value: '2024-05-01' } })
    fireEvent.click(screen.getByText('Save'))

    expect(submitted).toMatchObject({
      date: '2024-05-01',
      title: 'My memory',
      description: '',
      media: [],
      milestoneType: 'general',
      visibility: 'private',
      sharedWith: [],
    })
    expect(submitted.id).toBeTruthy()
  })

  it('hides the details fields until "+ Add details" is clicked', () => {
    render(<AddEntryForm onSubmit={() => {}} onCancel={() => {}} contacts={contacts} />)
    expect(screen.queryByLabelText('Description')).not.toBeInTheDocument()
    expect(screen.queryByLabelText('Visibility')).not.toBeInTheDocument()

    fireEvent.click(screen.getByText('+ Add details (photo, description, visibility, sharing)'))

    expect(screen.getByLabelText('Description')).toBeInTheDocument()
    expect(screen.getByLabelText('Visibility')).toBeInTheDocument()
  })

  it('includes expanded details in the submitted entry', () => {
    let submitted = null
    render(<AddEntryForm onSubmit={(entry) => { submitted = entry }} onCancel={() => {}} contacts={contacts} />)

    fireEvent.change(screen.getByLabelText('Title'), { target: { value: 'My memory' } })
    fireEvent.change(screen.getByLabelText('Date'), { target: { value: '2024-05-01' } })
    fireEvent.click(screen.getByText('+ Add details (photo, description, visibility, sharing)'))
    fireEvent.change(screen.getByLabelText('Description'), { target: { value: 'Details here' } })
    fireEvent.change(screen.getByLabelText('Image URL'), { target: { value: 'https://example.com/photo.jpg' } })
    fireEvent.change(screen.getByLabelText('Visibility'), { target: { value: 'public' } })
    fireEvent.click(screen.getByText('Save'))

    expect(submitted).toMatchObject({
      description: 'Details here',
      media: [{ type: 'image', url: 'https://example.com/photo.jpg' }],
      visibility: 'public',
    })
  })

  it('shows a contact picker only when visibility is set to shared, after expanding details', () => {
    render(<AddEntryForm onSubmit={() => {}} onCancel={() => {}} contacts={contacts} />)
    fireEvent.click(screen.getByText('+ Add details (photo, description, visibility, sharing)'))
    expect(screen.queryByLabelText('Share with')).not.toBeInTheDocument()

    fireEvent.change(screen.getByLabelText('Visibility'), { target: { value: 'shared' } })
    expect(screen.getByLabelText('Share with')).toBeInTheDocument()
    expect(screen.getByText('jordan')).toBeInTheDocument()
  })

  it('calls onCancel when the cancel button is clicked', () => {
    let cancelled = false
    render(<AddEntryForm onSubmit={() => {}} onCancel={() => { cancelled = true }} contacts={contacts} />)
    fireEvent.click(screen.getByText('Cancel'))
    expect(cancelled).toBe(true)
  })

  it('calls onCancel when the Escape key is pressed', () => {
    let cancelled = false
    render(<AddEntryForm onSubmit={() => {}} onCancel={() => { cancelled = true }} contacts={contacts} />)
    fireEvent.keyDown(document, { key: 'Escape' })
    expect(cancelled).toBe(true)
  })

  it('calls onCancel when the backdrop is clicked', () => {
    let cancelled = false
    const { container } = render(<AddEntryForm onSubmit={() => {}} onCancel={() => { cancelled = true }} contacts={contacts} />)
    fireEvent.click(container.firstChild)
    expect(cancelled).toBe(true)
  })

  it('does not call onCancel when the form content itself is clicked', () => {
    let cancelled = false
    render(<AddEntryForm onSubmit={() => {}} onCancel={() => { cancelled = true }} contacts={contacts} />)
    fireEvent.click(screen.getByText('Add entry'))
    expect(cancelled).toBe(false)
  })
})
```

Run `npm test -- AddEntryForm` now — expect FAIL, since the current implementation still has all fields visible at once and imports the deleted mock `contacts.js`.

Replace `app/src/components/AddEntryForm.jsx` entirely:
```jsx
import { useState } from 'react'
import { useCloseOnEscape } from '../lib/useCloseOnEscape'

export default function AddEntryForm({ onSubmit, onCancel, contacts }) {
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
            required
            className="flex-1 border border-border-strong rounded px-2 py-1 bg-surface text-text"
          />
        </div>

        {!showDetails && (
          <button
            type="button"
            onClick={() => setShowDetails(true)}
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
```

**Step 6: Run tests to verify they pass**

Run: `npm test -- AddEntryForm`
Expected: PASS (8 tests)

**Step 7: Update Header — remove the viewer-mode switcher, add a Contacts button**

The old "View as: Me/Friend/Public" switcher UI is being removed (the concept it simulated — viewing as someone else — is now real navigation to `/u/:username`). Replace it with a "Contacts" button that opens the `ContactsPanel` drawer, alongside the existing "+ Add entry" button.

Update `app/src/components/Header.test.jsx`: remove the three "View as" mode-button assertions and the `aria-pressed` toggle test entirely (that UI no longer exists). Replace with:
```jsx
import { render, screen, fireEvent } from '@testing-library/react'
import { describe, it, expect } from 'vitest'
import Header from './Header'

describe('Header', () => {
  it('renders the app name, contacts button, and add-entry button', () => {
    render(<Header onAddEntry={() => {}} onOpenContacts={() => {}} />)
    expect(screen.getByText('Timeline')).toBeInTheDocument()
    expect(screen.getByText('Contacts')).toBeInTheDocument()
    expect(screen.getByText('+ Add entry')).toBeInTheDocument()
  })

  it('calls onAddEntry when the add button is clicked', () => {
    let called = false
    render(<Header onAddEntry={() => { called = true }} onOpenContacts={() => {}} />)
    fireEvent.click(screen.getByText('+ Add entry'))
    expect(called).toBe(true)
  })

  it('calls onOpenContacts when the contacts button is clicked', () => {
    let called = false
    render(<Header onAddEntry={() => {}} onOpenContacts={() => { called = true }} />)
    fireEvent.click(screen.getByText('Contacts'))
    expect(called).toBe(true)
  })
})
```

Replace `app/src/components/Header.jsx` entirely:
```jsx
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
      </div>
    </header>
  )
}
```

This drops `Header`'s dependency on `useTimeline()`/`VIEWER_MODES` entirely — it's now a plain presentational component taking two callback props, no context needed.

**Step 8: Run the full suite**

Run: `npm test`
Expected: All tests pass, including `Header.test.jsx`'s new 3 tests.

**Step 9: Commit**

```bash
git add app/src/components/ContactsPanel.jsx app/src/components/ContactsPanel.test.jsx app/src/components/AddEntryForm.jsx app/src/components/AddEntryForm.test.jsx app/src/components/Header.jsx app/src/components/Header.test.jsx
git commit -m "Add ContactsPanel drawer, quick-capture AddEntryForm, and updated Header"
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

> **Amendment:** `Header` now takes `onOpenContacts` (Task 9) instead of reading viewer-mode from context, and `ContactsPanel` needs `isOpen`/`onClose` (drawer state) instead of always rendering. `AddEntryForm`'s `contacts` prop needs to be real accepted contacts (id + username of the *other* party), not an empty array — fetched here via `listContacts` and filtered/mapped, since `ContactsPanel` manages its own internal contacts state and doesn't expose it upward. The code below reflects this; the plan's original placeholder (`contacts={[]}`, no drawer state) is superseded.

Create `app/src/pages/TimelinePage.jsx`:
```jsx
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
- Sign up as user A (choose a username). Confirm the empty state renders ("Your timeline starts here" + "+ Add your first entry" CTA), not a bare blank page.
- Add an entry via quick-capture: fill only title + date, save — confirm it appears immediately without needing to touch "+ Add details".
- Add a second entry, this time clicking "+ Add details" first, filling description/image URL/visibility — confirm those fields round-trip correctly.
- Confirm the timeline rail (vertical line + dot per entry) renders correctly with 2+ entries.
- Sign up as user B in the other session.
- As A, click "Contacts" in the header — confirm it opens as a slide-over drawer (not always-visible), search for B's username, send a request.
- As B, open Contacts, see the pending incoming request (showing A's username, not a raw UUID), accept it.
- As A, add a "shared" entry with B selected in "Share with" (inside "+ Add details").
- As B, open Contacts — confirm A now appears as an accepted contact with a clickable link; click it and confirm it navigates to `/u/<A's username>`.
- On A's timeline as viewed by B: confirm B sees A's public and shared-with-B entries, but NOT A's private entry, and that no "View as" switcher exists anymore (real navigation only).
- As a third check: log out of B, and (without logging in) confirm `/u/<A's username>` redirects to `/login` (protected route working).
- Confirm no entries leak before the contact request was accepted (test the shared entry visibility both before and after accepting, if practical).
- Toggle your OS/browser dark mode preference and reload — confirm the app switches to the neutral-grey dark palette (not blue/navy-tinted), and that Inter is the rendered font (check computed `font-family` in devtools).

**Step 3: Fix any issues found, then commit**

```bash
git add -A
git commit -m "Fixes from two-account manual verification"
```

---

## Task 13: Final whole-branch review and finishing-a-development-branch

Once all tasks above are complete and manually verified, dispatch a final code-quality review across the whole branch (same pattern as the UI-prototype branch's final review), then use the `superpowers:finishing-a-development-branch` skill to merge or otherwise complete the branch.
