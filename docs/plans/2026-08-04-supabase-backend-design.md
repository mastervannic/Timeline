# Real Backend + Multi-User Auth — Design

*v0.1, drafted 4 August 2026*

## Goal

Replace the UI prototype's mock data and `localStorage` persistence with a real, multi-user backend on Supabase: real signup/login, real user-to-user contact relationships, and per-entry visibility enforced by the database itself (Row Level Security) rather than simulated client-side.

## Why Supabase

- Postgres Row Level Security maps directly onto this app's core differentiator — per-entry visibility (private/shared/public). RLS policies enforce "who can see this row" at the database layer, the same class of protection that would have limited the damage in the Timehop breach the original concept doc cites as a cautionary tale.
- Production-grade auth (password hashing, session handling, MFA-capable) without building it from scratch.
- Still standard Postgres underneath — not deep vendor lock-in; self-hostable or migratable later if this gets acquired, consistent with the "clean architecture for acquisition" reasoning in `timeline-concept.md`.

## Data Model

**`profiles`** (one row per authenticated user, keyed to `auth.users.id`)
- `id` (uuid, PK, references `auth.users`)
- `username` (text, unique, not null)
- `created_at` (timestamptz)

**`contacts`** (a directed request that becomes mutual once accepted)
- `id` (uuid, PK)
- `requester_id` (uuid, references `profiles.id`)
- `addressee_id` (uuid, references `profiles.id`)
- `status` (text: `'pending' | 'accepted'`)
- `created_at` (timestamptz)
- Two people are "contacts" when a row exists between them with `status = 'accepted'`, regardless of who originally sent the request.

**`entries`** (replaces the mock `seedEntries` shape, now owned by a real user)
- `id` (uuid, PK)
- `owner_id` (uuid, references `profiles.id`)
- `date` (date)
- `title` (text)
- `description` (text)
- `media` (jsonb — same `[{ type, url }]` shape as the prototype)
- `milestone_type` (text)
- `visibility` (text: `'private' | 'shared' | 'public'`)
- `shared_with` (uuid[] — array of `profiles.id`, only meaningful when `visibility = 'shared'`)
- `source` (text: `'manual'`, future: `'imported'`)
- `created_at` (timestamptz)

## Row Level Security

- **Own entries**: a user can `select`/`insert`/`update`/`delete` rows where `owner_id = auth.uid()`, unconditionally.
- **Other users' entries**: a user can `select` a row where:
  - `visibility = 'public'`, OR
  - `visibility = 'shared'` AND `auth.uid()` is in `shared_with` AND an `accepted` `contacts` row exists between `auth.uid()` and the entry's `owner_id`.
- **`contacts`**: a user can `select` rows where they are either `requester_id` or `addressee_id`. A user can `insert` a row as `requester_id = auth.uid()`. Only the `addressee_id` can `update` a row's `status` to `'accepted'` (accepting) or delete it (declining).
- **`profiles`**: readable by any authenticated user (needed for username search); a user can only `update` their own row.

This means `getVisibleEntries` (the prototype's client-side filtering logic) becomes obsolete for real data — the database only ever returns rows the querying user is allowed to see. No equivalent client-side filtering step is needed after migration.

## Auth & Routing

- Email + password signup/login via Supabase Auth. Signup also collects a `username` (checked for uniqueness against `profiles`) and creates the `profiles` row.
- Routes (via `react-router-dom`): `/login`, `/signup`, `/` (your own timeline, requires auth), `/u/:username` (someone else's timeline, RLS-filtered automatically).
- The prototype's "View as: Me/Friend/Public" switcher is removed — it simulated multi-user viewing with mock data, which is no longer needed once viewing is real navigation to a real other account.

## Contacts UI

- A contacts panel: search by username, send a request, see incoming pending requests (accept/decline), see your accepted contacts list.
- The accepted contacts list replaces the hardcoded mock `contacts.js` as the source for `AddEntryForm`'s "Share with" picker.

## Migration of Existing Prototype Code

- **Kept largely as-is**: `Header`, `TimelineView`, `EntryCard`, `EntryDetail`, `AddEntryForm`, `VisibilityBadge` — these are presentational/composition components that don't need to know whether data comes from `localStorage` or Supabase.
- **Rewritten**: `TimelineContext` — instead of `useReducer` + `localStorage`, becomes a thin wrapper around `supabase.from('entries').select()/insert()`, scoped to whichever profile's timeline is being viewed (own vs. `/u/:username`).
- **Removed**: `src/lib/visibility.js` (client-side filtering, superseded by RLS), `src/data/seedEntries.js` and `src/data/contacts.js` (mock data — real accounts start empty).
- **New**: an `AuthContext` (or equivalent) for the current session, `LoginForm`/`SignupForm`, a `ContactsPanel`, a Supabase client module reading `VITE_SUPABASE_URL`/`VITE_SUPABASE_PUBLISHABLE_KEY` from env vars.

## Deployment Posture

Running locally against a real (cloud) Supabase project for now. Built with future public deployment in mind: credentials via env vars (`.env`, gitignored; `.env.example` committed as a template), no hardcoded localhost assumptions.

## Out of Scope (this pass)

- Public hosting of the frontend itself.
- Magic-link/OAuth login.
- Facebook/Instagram import, anniversary/reminder engine (future slices per `timeline-concept.md`).
- Real photo upload (media is still a URL field, same as the prototype).

---
*Supabase project: `https://fztjiraqicoeqqbnlocu.supabase.co` (credentials in `app/.env`, gitignored).*
