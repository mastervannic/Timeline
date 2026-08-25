# Auto-Created "Created Timeline Account" Entry — Design

*v0.1, drafted 25 August 2026*

## Goal

Once a user completes the mandatory birthdate onboarding (`docs/plans/2026-08-25-birthdate-onboarding-design.md`), automatically create a first, permanent entry — "Created Timeline Account," dated today — so a new timeline never starts completely blank.

## Why This Has To Happen After Birthdate Onboarding, Not At Signup

The `entries_not_before_birthdate` trigger added for the birthdate feature rejects any entry insert when the owner's `birthdate` is null. A brand-new signup has no birthdate yet, so no entry — automatic or otherwise — can be created before onboarding completes. The only place this can happen is right after `setBirthdate` succeeds in `BirthdateOnboarding`.

## Locking: a Real Row, Not Editable or Deletable

Unlike the "Born" marker (synthetic, computed from `profiles.birthdate`, never a real `entries` row), this is a genuine row the user could otherwise edit or delete like any entry — except this one shouldn't be removable, ever.

Today, nothing in the app can edit or delete *any* entry (`EntryDetail` is view-only; `TimelineContext` only exposes `addEntry`), so "locked" costs nothing yet. But it needs to hold up once edit/delete are eventually built. Approach, mirroring the birthdate trigger's defense-in-depth style:

- Mark the row with `entries.source = 'system'` (an existing free-text column, previously only `'manual'` | future `'imported'` — no schema change needed, no check constraint currently restricts its values).
- Add a new trigger, `enforce_system_entry_immutable`, `before update or delete on entries`, raising an exception whenever `OLD.source = 'system'`. This blocks the row at the database level regardless of whether the blocking comes from a future UI feature or a direct API call — the same posture as the birthdate trigger.

## Where It's Created

A new `lib/entries.js` module, `createAccountCreatedEntry({ ownerId, date })`, doing a direct `supabase.from('entries').insert(...)` — not through `TimelineContext.addEntry`, since `BirthdateOnboarding` isn't rendered inside a `TimelineProvider` (per `App.jsx`'s route tree, `/welcome` only wraps `ProtectedRoute`). Called from `BirthdateOnboarding.handleSubmit` right after `setBirthdate` succeeds.

Defaults: `title: 'Created Timeline Account'`, `date` = today (local, not UTC — reusing the same local-date construction already used for `calculateAge`'s "today" and the birthdate `max` attribute, keeping both consistent rather than having two different "today"s in the same file), `description: 'The day I started my Timeline.'`, `milestone_type: 'milestone'`, `visibility: 'private'` (matches the app's default), `shared_with: []`, `source: 'system'`.

## Failure Handling

Best-effort, non-blocking: if this insert fails, the birthdate save (the essential part) has already succeeded, and the user shouldn't be stranded on the onboarding screen over a bonus entry. Wrapped in its own try/catch inside `handleSubmit`, logged to the console, never surfaced as a form error, never prevents the celebration/navigation from proceeding.

## Closing a Related Gap: `/welcome` Revisit Guard

Previously flagged (birthdate-onboarding code review) as low-stakes: nothing stops an already-onboarded user from revisiting `/welcome` and resubmitting — harmless for birthdate alone (just rewrites the same value), but this feature makes it produce a visible duplicate "Created Timeline Account" entry every time. Closing it now: `BirthdateOnboarding` checks `profile?.birthdate` on mount (from `useAuth()`) and redirects to `/` immediately if already set, before ever rendering the form.

## Testing

Colocated vitest + testing-library, matching existing convention:
- `lib/entries.js`'s `createAccountCreatedEntry` — request shape, success/error paths.
- `BirthdateOnboarding`'s new entry-creation call: fires with the right args after a successful save; a failure doesn't block the success path or surface as a form error.
- `BirthdateOnboarding`'s new revisit-guard: redirects to `/` when `profile.birthdate` is already set on mount.
- DB trigger: manual verification via the Supabase SQL Editor (same posture as the birthdate trigger — no automated migration test harness in this repo).

## Out of Scope (this pass)

- Any UI treatment distinguishing "system" entries from manual ones on the timeline itself (no visual badge, etc.) — they render through the same `EntryCard` as anything else.
- Actual edit/delete functionality for entries in general (doesn't exist yet) — this design only ensures the DB-level block is ready for whenever that gets built.
