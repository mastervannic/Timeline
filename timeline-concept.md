# Timeline — Project Concept Document

*Living document — v0.1, drafted 10 July 2026*

## 1. The Idea

Timeline is a social platform built around organising your own life history, rather than broadcasting a real-time feed. Every user's account starts on their birthdate, and from that point forward (or backward, as memories/records are found) they can catalogue events, milestones, photos, and media on the specific date they occurred.

The philosophy is additive and low-pressure: like building a family tree, users chip away at it over time. Scan some childhood photos one day, add a memory you suddenly recalled the next, log today's milestone as it happens. There's no expectation of completeness on day one — the timeline is meant to *become* complete over years of casual contribution.

## 2. Core Nature: Hybrid, Private-by-Default

This is not a broadcast social network and not a purely private journal — it's both, resolved per-entry:

- **Default state**: entries are private when created. The primary motivation for using Timeline is organising your own history for yourself, not performing for an audience.
- **Sharing moments**: users can choose to make an entry public or share it with specific people either (a) at time of creation, or (b) later — most naturally when the app resurfaces it on an anniversary/memory notification ("this happened 3 years ago today — want to share it?").
- **Why this matters**: it removes the activation-energy problem of social platforms (nobody has to decide "is this good enough to post" while just trying to capture a memory) and turns the anniversary engine into the natural sharing trigger, rather than sharing being a separate, effortful decision.

**Design consequence**: visibility is a property of the *entry*, not the *timeline as a whole*. Each entry needs its own visibility field (private / shared with specific people / public) and viewer-specific filtering when someone else looks at your timeline (they only ever see the subset of entries you've exposed to them).

## 3. Data Control & Trust

- Users retain control of their own data; the product's core trust pitch is "you decide what's shared and when."
- This closely parallels the appeal of family-tree building (Ancestry, MyHeritage) — deeply personal, collaborative-over-time, primarily for yourself and your family rather than a public audience.
- Monetization: ad-based revenue is the likely path. Worth being deliberate about ad targeting approach (contextual vs. deeply behavioral) so it doesn't undercut the "we protect your data" trust pitch that's central to getting people to backfill sensitive history in the first place.
- Acquisition down the track is not a concern — if the price is right, that's a fine outcome. This actually argues *for* clean architecture and a tidy data model from day one, since that's what makes a codebase attractive to acquire later.

## 4. Facebook / Instagram Integration — Two Separate Problems

### 4a. Outbound sharing (Timeline → Facebook)
Low-risk, low-effort. Use Facebook's Share Dialog — opens a pre-filled post for the user to confirm. No stored access token, no read access to their account, no ongoing API connection to maintain or secure.

Instagram is harder for outbound posting — Meta gates its Content Publishing API behind Business/Creator accounts, so posting out to a personal IG account isn't realistically available. For v1: support Facebook share, let Instagram be "save image, user posts manually."

### 4b. Inbound import (Facebook/Instagram → Timeline)
Preferred approach: **parse the user's one-time data export**, not a live OAuth API connection.

Rationale:
- Meta has previously and unilaterally discontinued third-party API access to Instagram content (this actually happened to Timehop, breaking their Instagram integration entirely, outside their control).
- A static export file is under your control once downloaded — no ongoing token to secure, no dependency on Meta's API roadmap.
- Fits the "chip away at it" philosophy: user downloads their Facebook/Instagram export once, runs it through Timeline's importer, and gets a batch of *candidate* entries (posts, photos with EXIF/timestamps, check-ins, Facebook's own "life events") to review.
- **Import should be a review queue, not an auto-populate**: the importer proposes candidate entries, the user curates and commits them to their actual timeline. This preserves the "user controls their own data" principle and avoids dumping noisy/unwanted content straight onto a curated life record.

## 5. Precedent Research

### Timehop — closest direct precedent
- Started 2011 as "4SquareAnd7YearsAgo" at a Foursquare hackathon; became a "this day in your history" resurfacing app pulling from connected social accounts.
- Grew well early (1M+ iOS downloads by 2014, Top 200 App Store), raised Series B funding.
- **UI redesign backlash (2016)**: replaced the scrolling timeline with a paginated layout and removed popular features — over 7,000 one-star App Store reviews, CEO stepped down shortly after. *Lesson: people are protective of how their personal history is presented; don't casually mess with the core timeline UX.*
- **Data breach (2018)**: compromised names/emails of 21 million users (essentially their whole base), ~4.7M phone numbers also exposed. Root cause included compromised admin credentials and login processes not protected by MFA prior to the breach. Access tokens for connected social accounts were among the compromised data. *Lesson: a service holding people's life history and social auth tokens is a high-value, high-damage breach target — access control hygiene (MFA, minimal token retention) isn't optional.*
- **Outcome**: not a shutdown — acquired by Sincere Corporation (also owns Punchbowl, Lovebird, Memento) in June 2023; still running with 20M+ users as of 2025. Shows the category is viable and consolidation/acquisition is a realistic, non-catastrophic endpoint.
- **API dependency risk**: Meta discontinued the ability for users to see Instagram content in Timehop via connected accounts — a feature entirely outside Timehop's control. Directly supports the "import from export file, not live API" decision above.

### Adjacent category — "digital legacy" / family storytelling apps
StoryWorth, Remento, MyLifeLedger, Life Legacy, Saga, and similar apps overlap conceptually but solve a different problem: *retrospective, prompted storytelling*, usually aimed at capturing an elderly relative's life story before it's lost (weekly email prompts, guided conversations, compiled into a keepsake book). Timeline's job is different — *ongoing, self-directed, chronological record-building*, starting from birth and continuing indefinitely, not a bounded interview project. No dominant player currently owns this exact angle, which is opportunity, but also means the long-term retention model (keeping people adding entries over years, not just during an initial burst) hasn't been definitively proven by a category leader yet.

## 6. Open Design Questions (next to work through)

- **Entry data model**: fields for date, media, visibility, milestone type, tags, source (manual vs. imported), and per-viewer visibility resolution.
- **Feed vs. profile behaviour**: when an old entry is newly made public, does it appear as "new" in followers' feeds while staying pinned to its true historical date on the profile? (Likely both — surfaced once in-feed, permanently anchored to the real date on the profile.)
- **Onboarding/import strategy**: shape of the Facebook/Instagram export parser — what fields are realistically extractable, how the review queue UI works.
- **Anniversary/reminder engine**: notification cadence, digest vs. single-day nudges, how "make this public" prompts are surfaced without feeling like pressure.
- **Privacy/visibility UI**: how per-entry sharing controls are presented so they're fast (low friction at capture time) without being a trap (accidental oversharing).

---
*This document will be updated as the concept develops further.*
