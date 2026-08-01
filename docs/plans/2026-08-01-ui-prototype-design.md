# Timeline UI Prototype — Design

*v0.1, drafted 1 August 2026*

## Goal

Build a clickable, frontend-only prototype of the Timeline app to validate the core UX before any backend/auth/import work. Focus is on getting the *feel* right for two things the concept doc calls out as highest-risk:

1. The scrolling chronological timeline view (Timehop's 2016 redesign backlash shows how badly this can go wrong).
2. The low-friction add-entry capture flow with per-entry visibility.

No backend, no auth, no real Facebook/Instagram SDK integration in this pass — those are future work once the UX is validated.

## Tech Stack

- React + Vite, JavaScript (no TypeScript for this pass)
- Tailwind CSS for styling
- No backend: entries seeded from mock data, user-added entries persisted to `localStorage` so the add-entry flow feels real across reloads

## Entry Data Model

```js
{
  id: string,
  date: "YYYY-MM-DD",                // date the event occurred, not creation date
  title: string,
  description: string,
  media: [{ type: "image", url }],   // placeholder images for the prototype
  milestoneType: "general" | "milestone" | "photo",
  visibility: "private" | "shared" | "public",
  sharedWith: [contactId, ...],       // only relevant when visibility === "shared"
  source: "manual" | "imported",      // always "manual" in this prototype
  createdAt: timestamp
}
```

## Viewer Simulation

A "view as" switcher (Me / Friend / Public) demonstrates the per-viewer visibility filtering that's central to the concept doc (section 2):

- **Me** — sees all entries.
- **Friend** — sees `public` entries, plus `shared` entries where a mock friend contact ID is in `sharedWith`.
- **Public** — sees only `public` entries.

## Components & Architecture

- **App shell** — header with app name, viewer switcher, "+ Add entry" button.
- **Timeline view** — vertical scrolling list of entries, chronological, with year markers as anchors while scrolling.
- **Entry card** — title, date, thumbnail, visibility badge (badge only shown in "Me" view); click through to a detail view with full description + media.
- **Add-entry form/modal** — date picker, title, description, image placeholder, milestone type dropdown, visibility selector (with contact picker when "shared" is chosen).
- **`TimelineContext`** — holds entries (seeded + localStorage-persisted), current viewer mode, and visibility-filtering logic; consumed by any component that needs to know what's currently visible.

State management: React Context + `useReducer` for entries (add/edit); `useState` for viewer-mode toggle. No external state library needed at this scale.

## Out of Scope (this pass)

- Auth / real user accounts
- Backend / persistence beyond localStorage
- Facebook Share Dialog / Instagram integration
- Facebook/Instagram data export import & review queue
- Anniversary/reminder notification engine
- Real photo upload (placeholder images only)

## Next Steps

Once this prototype validates the core feel, the next slices (per the concept doc's open questions) are: real backend + auth, the import review queue, and the anniversary/reminder engine.
