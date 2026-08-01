# Timeline (UI prototype)

Frontend-only, clickable prototype of Timeline — a personal life-history
timeline app. Validates the scrolling chronological timeline UX and the
low-friction, visibility-aware add-entry flow before any backend/auth work.

See `../docs/plans/2026-08-01-ui-prototype-design.md` for the design and
`../timeline-concept.md` for the product concept.

## Development

```bash
npm install
npm run dev    # start the dev server
npm test       # run the test suite
npm run lint   # lint
```

No backend: entries are seeded from mock data and persisted to
`localStorage` as you add them.
