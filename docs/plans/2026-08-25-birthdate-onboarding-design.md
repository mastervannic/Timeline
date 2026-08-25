# Birthdate Onboarding — Design

*v0.1, drafted 25 August 2026*

## Goal

`timeline-concept.md` states the timeline starts on the user's birthdate, but nothing in the schema or app captures it today. Add a mandatory, unskippable onboarding step right after signup that collects it, and make it the real, enforced start of the timeline rather than a suggestion.

## Data Model

**`profiles`** gains one column:
- `birthdate` (date, nullable)

Nullable because the row is created at signup, before onboarding runs. "Onboarding complete" is simply `birthdate is not null` — no separate flag needed.

A trigger on `entries` (before insert or update) rejects any row where `date < (select birthdate from profiles where id = owner_id)`. This is the actual enforcement; client-side restrictions below are convenience only, mirrored on top of it, never a substitute for it.

## Onboarding Gate

- New `RequireBirthdate` guard, composed the same way `ProtectedRoute` already guards on session presence. Redirects to `/welcome` whenever the logged-in user's profile has no `birthdate`. Structural rather than a signup-only redirect — also catches refresh, back-button navigation, or any future account missing one.
- New `/welcome` route + `BirthdateOnboarding` component: "Please enter your date of birth to start your timeline," a date input, submit writes `birthdate` via a new helper, then a brief birth-themed success animation (plain CSS, no new dependency) before navigating to `/`.
- `AuthContext` is extended to also fetch the logged-in user's own `profiles` row (currently it only tracks the session), exposing `profile`/`profileLoading` alongside `session`/`loading`, so both the route guard and the timeline can read `birthdate` without redundant fetches.

## Timeline Rendering

- `TimelineView` synthesizes a permanent "Born — [date]" marker from `profile.birthdate` and renders it as the first item, using the existing year-marker/timeline-dot visual language. Not a row in `entries` — not editable, not deletable, always present once birthdate is set.
- `AddEntryForm`'s date input gets `min={profile.birthdate}`, so the native date picker itself won't offer a date before it.

## Error Handling

- If saving the birthdate fails (network/DB error), show the error inline on `/welcome` and keep the user there — never let a failed save silently pass them through to a timeline with no birthdate set.
- The `entries` trigger is the backstop if the client-side `min` is ever bypassed (direct API call, stale bundle, etc.) — same defense-in-depth posture as RLS backing up the existing visibility rules.

## Testing

Colocated vitest + testing-library, matching existing convention:
- `RequireBirthdate` redirect behavior (with/without birthdate, loading state)
- `BirthdateOnboarding` submit success and error paths
- `TimelineView`'s Born-marker rendering and ordering
- `AddEntryForm`'s `min` date wiring

## Out of Scope (this pass)

- Editing birthdate after onboarding (settings page — future work).
- Approximate/year-only birthdates.
- Retroactively backfilling `birthdate` for any pre-existing accounts created before this feature (none exist yet outside of test signups).
