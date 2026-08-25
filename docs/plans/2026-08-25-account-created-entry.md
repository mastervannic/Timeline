# Auto-Created "Created Timeline Account" Entry Implementation Plan

> **For Claude:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Right after a user completes birthdate onboarding, automatically create a permanent, locked "Created Timeline Account" entry dated today, so a brand-new timeline never starts completely blank.

**Architecture:** A new `entries.source = 'system'` value (no schema change needed — `source` is free text already) marks the row, enforced immutable by a new Postgres trigger mirroring the existing birthdate trigger's defense-in-depth style. A new `lib/entries.js` module inserts it directly (bypassing `TimelineContext`, which isn't mounted on `/welcome`), called from `BirthdateOnboarding` right after `setBirthdate` succeeds, best-effort/non-blocking. Also closes a previously-flagged gap this feature would otherwise make visible: `BirthdateOnboarding` now redirects away immediately if the profile already has a birthdate, preventing a duplicate entry on every revisit.

**Tech Stack:** React 19, react-router-dom 7, Supabase (Postgres + Auth), Vitest + @testing-library/react.

**Design doc:** `docs/plans/2026-08-25-account-created-entry-design.md`

**Test-running note:** this repo's working directory is a Windows network share (UNC path). Vitest's worker processes fail to start over a UNC path — always `cd` to the mapped drive letter first (e.g. `Z:\...\app`), or run tests inside the Docker container. A worker-startup flake ("Timeout waiting for worker to respond") occasionally happens on this share even from the mapped drive and is unrelated to code changes — just retry the run.

---

### Task 1: Database — lock `source = 'system'` entries against update/delete

**Files:**
- Create: `supabase/migrations/003_entries_system_immutable.sql`
- Modify: `supabase/schema.sql`

No automated test harness for schema changes in this repo — verification is manual, via the Supabase Dashboard SQL Editor, same as the two prior migrations.

**Step 1: Write the migration**

```sql
-- supabase/migrations/003_entries_system_immutable.sql
-- Locks any entry with source = 'system' (e.g. the auto-created
-- "Created Timeline Account" entry) against ever being updated or
-- deleted, at the database level.
-- Run this once in the Supabase Dashboard SQL Editor.

create or replace function public.enforce_system_entry_immutable()
returns trigger
language plpgsql
as $$
begin
  if old.source = 'system' then
    raise exception 'System-generated entries cannot be edited or deleted';
  end if;
  return coalesce(new, old);
end;
$$;

create trigger entries_system_immutable
  before update or delete on public.entries
  for each row execute function public.enforce_system_entry_immutable();
```

**Step 2: Update `schema.sql` so a fresh install matches**

Append the same function + trigger from Step 1 to the end of the `-- entries ---` section in `supabase/schema.sql` (after the `entries_not_before_birthdate` trigger added by the previous migration).

**Step 3: Run the migration against the live project**

Paste `supabase/migrations/003_entries_system_immutable.sql`'s contents into the Supabase Dashboard SQL Editor (Project → SQL Editor → New query) and run it.

**Step 4: Manually verify**

Using a real `entries` row you own (any existing manual entry), confirm normal entries are unaffected:
```sql
update public.entries set title = 'still editable' where id = '<some manual entry id>' and source = 'manual';
```
Expected: succeeds.

Then insert a fake system row and confirm it's locked:
```sql
insert into public.entries (owner_id, date, title, source) values ('<your profile id>', current_date, 'test system entry', 'system') returning id;
update public.entries set title = 'edited' where id = '<returned id>';
```
Expected: the `update` raises the `System-generated entries cannot be edited or deleted` exception. Clean up the test row afterward:
```sql
-- This delete will also fail by design -- that's the point. You'll need
-- to temporarily disable the trigger to remove test data:
alter table public.entries disable trigger entries_system_immutable;
delete from public.entries where title = 'test system entry';
alter table public.entries enable trigger entries_system_immutable;
```

**Step 5: Commit**

```bash
git add supabase/migrations/003_entries_system_immutable.sql supabase/schema.sql
git commit -m "Lock system-sourced entries against update/delete at the DB level"
```

---

### Task 2: `lib/entries.js` — `createAccountCreatedEntry` helper

**Files:**
- Create: `app/src/lib/entries.js`
- Test: `app/src/lib/entries.test.js`

**Step 1: Write the failing test**

```js
// app/src/lib/entries.test.js
import { describe, it, expect, vi } from 'vitest'
import { createAccountCreatedEntry } from './entries'
import { supabase } from './supabaseClient'

vi.mock('./supabaseClient', () => ({
  supabase: { from: vi.fn() },
}))

describe('createAccountCreatedEntry', () => {
  it('inserts a locked, system-sourced account-created entry', async () => {
    const insert = vi.fn().mockResolvedValue({ error: null })
    supabase.from.mockReturnValue({ insert })

    const result = await createAccountCreatedEntry({ ownerId: 'user-1', date: '2026-08-25' })

    expect(supabase.from).toHaveBeenCalledWith('entries')
    expect(insert).toHaveBeenCalledWith({
      owner_id: 'user-1',
      date: '2026-08-25',
      title: 'Created Timeline Account',
      description: 'The day I started my Timeline.',
      milestone_type: 'milestone',
      visibility: 'private',
      shared_with: [],
      source: 'system',
    })
    expect(result.error).toBeNull()
  })

  it('returns the error if the insert fails', async () => {
    const insert = vi.fn().mockResolvedValue({ error: { message: 'DB down' } })
    supabase.from.mockReturnValue({ insert })

    const result = await createAccountCreatedEntry({ ownerId: 'user-1', date: '2026-08-25' })

    expect(result.error.message).toBe('DB down')
  })
})
```

**Step 2: Run it, confirm it fails**

```bash
npx vitest run src/lib/entries.test.js
```
Expected: FAIL — module doesn't exist.

**Step 3: Implement**

```js
// app/src/lib/entries.js
import { supabase } from './supabaseClient'

export async function createAccountCreatedEntry({ ownerId, date }) {
  const { error } = await supabase.from('entries').insert({
    owner_id: ownerId,
    date,
    title: 'Created Timeline Account',
    description: 'The day I started my Timeline.',
    milestone_type: 'milestone',
    visibility: 'private',
    shared_with: [],
    source: 'system',
  })
  return { error }
}
```

**Step 4: Run tests, confirm pass**

```bash
npx vitest run src/lib/entries.test.js
```
Expected: PASS.

**Step 5: Commit**

```bash
git add app/src/lib/entries.js app/src/lib/entries.test.js
git commit -m "Add createAccountCreatedEntry helper"
```

---

### Task 3: `BirthdateOnboarding` — create the entry, and guard against revisits

**Files:**
- Modify: `app/src/components/BirthdateOnboarding.jsx`
- Test: `app/src/components/BirthdateOnboarding.test.jsx`

**Step 1: Update the test file's mocks and add new tests**

Add a mock for the new module, and import `createAccountCreatedEntry`:

```js
import { createAccountCreatedEntry } from '../lib/entries'
```

```js
vi.mock('../lib/entries', () => ({
  createAccountCreatedEntry: vi.fn(),
}))
```

Add a `beforeEach` so every test gets a working default without needing its own setup (existing tests don't reference this module at all, so they need a sane default to avoid crashing on an unconfigured mock):

```js
describe('BirthdateOnboarding', () => {
  beforeEach(() => {
    createAccountCreatedEntry.mockResolvedValue({ error: null })
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  // ...existing tests unchanged below this point...
```

(Add `beforeEach` to the existing `import { ... } from 'vitest'` line if not already imported.)

Add these new tests:

```js
  it('creates the "Created Timeline Account" entry after a successful save', async () => {
    const refreshProfile = vi.fn().mockResolvedValue()
    useAuth.mockReturnValue({ session: { user: { id: 'user-1' } }, profile: null, refreshProfile })
    setBirthdate.mockResolvedValue({ error: null })

    renderPage()
    fireEvent.change(screen.getByLabelText('Date of birth'), { target: { value: '1994-03-12' } })
    fireEvent.click(screen.getByText('Start my timeline'))

    await waitFor(() =>
      expect(createAccountCreatedEntry).toHaveBeenCalledWith({
        ownerId: 'user-1',
        date: expect.stringMatching(/^\d{4}-\d{2}-\d{2}$/),
      })
    )
  })

  it('still shows the celebration even if creating the account-created entry fails', async () => {
    const refreshProfile = vi.fn().mockResolvedValue()
    useAuth.mockReturnValue({ session: { user: { id: 'user-1' } }, profile: null, refreshProfile })
    setBirthdate.mockResolvedValue({ error: null })
    createAccountCreatedEntry.mockResolvedValue({ error: { message: 'insert failed' } })

    renderPage()
    fireEvent.change(screen.getByLabelText('Date of birth'), { target: { value: '1994-03-12' } })
    fireEvent.click(screen.getByText('Start my timeline'))

    expect(await screen.findByRole('status')).toBeInTheDocument()
  })

  it('redirects to / immediately if the profile already has a birthdate set', async () => {
    useAuth.mockReturnValue({
      session: { user: { id: 'user-1' } },
      profile: { birthdate: '1994-03-12' },
      refreshProfile: vi.fn(),
    })

    renderPage()

    expect(await screen.findByText('the timeline')).toBeInTheDocument()
    expect(screen.queryByLabelText('Date of birth')).not.toBeInTheDocument()
  })
```

**Step 2: Run it, confirm the new tests fail**

```bash
npx vitest run src/components/BirthdateOnboarding.test.jsx
```
Expected: the 3 new tests FAIL (no revisit guard yet, `createAccountCreatedEntry` never called), existing tests still PASS.

**Step 3: Implement**

Add the import and a local "today as YYYY-MM-DD, local time" helper — reused for both the date-of-birth picker's upper bound (previously computed with `new Date().toISOString().slice(0, 10)`, which is UTC and could be a day off near midnight) and the new entry's date, rather than having two different "today"s in the same file:

```jsx
import { useCallback, useEffect, useRef, useState } from 'react'
import { Navigate, useNavigate } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import { setBirthdate } from '../lib/auth'
import { createAccountCreatedEntry } from '../lib/entries'
```

```jsx
function localTodayString() {
  const now = new Date()
  const year = now.getFullYear()
  const month = String(now.getMonth() + 1).padStart(2, '0')
  const day = String(now.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}
```

Update the component to destructure `profile`, add the revisit guard, replace the `max` attribute's date computation, and create the entry after a successful save:

```jsx
export default function BirthdateOnboarding() {
  const { session, profile, refreshProfile } = useAuth()
  const [birthdate, setBirthdateValue] = useState('')
  const [error, setError] = useState(null)
  const [submitting, setSubmitting] = useState(false)
  const [celebrating, setCelebrating] = useState(false)
  const navigate = useNavigate()
  const navigatedRef = useRef(false)

  const handleSubmit = async (e) => {
    e.preventDefault()
    setError(null)
    setSubmitting(true)
    try {
      const { error: saveError } = await setBirthdate({ userId: session.user.id, birthdate })
      if (saveError) {
        setError(saveError.message)
        return
      }
      const { error: entryError } = await createAccountCreatedEntry({
        ownerId: session.user.id,
        date: localTodayString(),
      }).catch((thrown) => ({ error: thrown }))
      if (entryError) {
        // Best-effort: the birthdate save already succeeded, so a failure
        // here shouldn't block onboarding or be shown as a form error.
        console.error('Failed to create the "Created Timeline Account" entry:', entryError)
      }
      await refreshProfile()
      setCelebrating(true)
    } catch {
      setError('Something went wrong saving your birthdate. Please try again.')
    } finally {
      setSubmitting(false)
    }
  }

  const goHome = useCallback(() => {
    if (navigatedRef.current) return
    navigatedRef.current = true
    navigate('/')
  }, [navigate])

  useEffect(() => {
    if (!celebrating) return
    const timer = setTimeout(goHome, CELEBRATION_FALLBACK_MS)
    return () => clearTimeout(timer)
  }, [celebrating, goHome])

  if (profile?.birthdate) {
    return <Navigate to="/" replace />
  }

  if (celebrating) {
    return (
      <div className="max-w-sm mx-auto mt-16 p-6 bg-surface border border-border rounded-lg flex flex-col items-center gap-2 py-10">
        <span
          role="status"
          className="text-4xl animate-birth"
          onAnimationEnd={goHome}
          aria-label="Your timeline begins"
        >
          🎉
        </span>
        <p className="text-sm font-semibold text-text">Your timeline begins!</p>
        <p className="text-sm text-text-secondary text-center">{celebrationMessage(birthdate)}</p>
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
          value={birthdate}
          onChange={(e) => setBirthdateValue(e.target.value)}
          max={localTodayString()}
          required
          className="mt-1 border border-border-strong rounded px-2 py-1 bg-surface text-text"
        />
      </label>
      <button
        type="submit"
        disabled={submitting}
        className="px-3 py-1 rounded bg-accent hover:bg-accent-hover text-accent-contrast font-semibold disabled:opacity-60 disabled:cursor-not-allowed"
      >
        {submitting ? 'Saving…' : 'Start my timeline'}
      </button>
    </form>
  )
}
```

(`CELEBRATION_FALLBACK_MS`, `calculateAge`, and `celebrationMessage` above the component are unchanged from the existing file — only the import line, the new `localTodayString` helper, the `profile` destructure + revisit guard, the `max` attribute, and the entry-creation call inside `handleSubmit` are new/changed.)

**Step 4: Run tests, confirm pass**

```bash
npx vitest run src/components/BirthdateOnboarding.test.jsx
```
Expected: PASS, all tests (old and new).

**If the two timing-sensitive existing tests flake** (`'calculates and displays the personalized age message'` and `'navigates home via the fallback timer even if animationend never fires'`, both of which manually flush microtasks with `await Promise.resolve()` three times before asserting) — the new `createAccountCreatedEntry` call adds another async hop to `handleSubmit`. If either test fails to see the celebration state in time, add one more `await Promise.resolve()` to that test's flush sequence and re-run. This is a real, expected consequence of adding an await to the function under test, not a bug — verify by running, don't guess the exact count in advance.

**Step 5: Commit**

```bash
git add app/src/components/BirthdateOnboarding.jsx app/src/components/BirthdateOnboarding.test.jsx
git commit -m "Create a locked 'Created Timeline Account' entry after onboarding, guard /welcome against revisits"
```

---

### Task 4: Full verification pass

**Step 1: Run the entire suite**

```bash
cd Z:\...\app  # mapped drive, not the UNC path
npx vitest run
```
Expected: PASS, 0 failures. (Retry once if you hit the "Timeout waiting for worker to respond" flake described at the top of this plan.)

**Step 2: Lint**

```bash
npm run lint
```
Expected: only the two pre-existing `only-export-components` warnings (`AuthContext.jsx`, `TimelineContext.jsx`) — no new warnings or errors.

**Step 3: Manual smoke test**

On KITT (after `git pull && docker compose up --build`, and after running Task 1's migration in the Supabase SQL Editor):
1. Delete any existing test account (Supabase Dashboard → Authentication → Users) so you can sign up fresh.
2. Sign up, complete birthdate onboarding.
3. After the celebration, confirm the timeline shows two things at the top: the "Born" marker, then a "Created Timeline Account" entry dated today.
4. Manually navigate back to `/welcome` in the address bar — confirm it immediately bounces you to `/` rather than showing the form again (and doesn't create a second entry).
5. In the Supabase SQL Editor, try to update or delete that entry directly (bypassing the UI) and confirm the trigger rejects it.

**Step 4: Final commit (only if the smoke test surfaced fixes)**

If everything passes with no changes needed, there's nothing to commit here — Tasks 1–3 already covered it.
