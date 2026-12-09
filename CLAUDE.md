# Garage Game

A phone-first, offline poker trainer (No-Limit Hold'em, $1/$2 home game) played against bots modeled
on the owner's real home-game players. React + TypeScript + Vite + Tailwind v4, Zustand, Dexie
(IndexedDB), installable PWA. No backend, no accounts, no network calls, no analytics.

Live at https://nnaramor.github.io/garage-game/ (GitHub Pages, deployed by CI).
The owner plays it on an iPhone, installed from Safari to the home screen. Plain-language,
non-jargon UI text; explain poker terms the first time they appear.

## Hard rules

- **Never put real player names, reads or banter in this repo**: not in code, tests, fixtures,
  docs or commit messages. The repo and site are public. Real players live only in a private
  "table pack" JSON the owner imports on the phone. Use the placeholder names (Alex, Sam, Jordan,
  Casey, Riley, Morgan, Taylor, Jamie) or made-up ones in tests. If the owner provides the pack,
  run `npx vite-node scripts/check-names.ts path/to/pack.json` before committing; it reads the
  names from the pack and must report none found. Don't copy the pack (or its names) into the repo.
- Only commit when `npm test` and `npm run e2e` both pass. CI blocks the deploy otherwise.
- Bots are scripted and deterministic for a seed. No ML. Profiles are data, not code.
- Not a GTO tool: the right answer is the one that wins against these particular opponents.
- Players can be he or she (`profile.gender`); user-facing text uses `pro(p)` from
  `src/profiles/pronouns.ts`, never a hard-coded he/his.

## Commands

```
npm install
npm run dev          # local dev server
npm test             # Vitest unit tests (tests/)
npm run e2e          # Playwright smoke tests against the production build (e2e/)
npm run build        # typecheck + production build
npx vite-node scripts/profile-report.ts 4000 garage [pack.json]   # how each profile plays in simulation
node scripts/gen-assets.cjs   # regenerate icons and iOS splash screens
```

In the Claude Code cloud container, Chromium is preinstalled and `@playwright/test` is pinned to the
matching version.

## Layout

- `src/engine/` rules: cards, seeded rng, 7-card evaluator, `Hand` betting state machine (side pots,
  min-raise and re-open rules, showdown order, 7-2 bounty), `Session` (rebuys, button, bounty debts).
- `src/equity/` ranges and range notation, exact + Monte Carlo equity (Web Worker), outs, pot odds.
- `src/bots/` the bot brain: preflop ranges from sliders and position, postflop hand buckets,
  `policy.ts` returns action *probabilities* (so `inverse.ts` can replay a hand and infer a villain's
  range), states/moods, quirks, adaptation to the hero, table style (home game vs. card room), peek tells (`peek.ts`).
- `src/profiles/` profile types, placeholder players, neighbors, editing + history, real-hand log, group sharing (`share.ts`), "tell me about your group" questions (`describe.ts`).
- `src/game/controller.ts` runs a session: seating, bot turns, states, reads, hand records.
- `src/training/` checkpoints (questions, grading, skill levels, tolerances), session assessment,
  leak report. `src/coach/` template coaching, end-of-hand summaries, and instant per-action feedback (`instant.ts`).
- `src/banter/` table talk: stock lines by event and voice (`stock.ts`), no-repeat memory, talkativeness, hero quick chat, rules corrections.
- `src/drills/` (drill generators and the review queue; `combos.ts` and `rangefilter.ts` carry context in the seed), `src/history/`, `src/hero/` (hero stats, luck ledger, mirror bot), `src/bankroll/`, `src/season/` (tourney-night seasons: rotation, standings, rake; the freezeout itself is `TournamentRules` in `Session`).
- `src/ui/` screens; `src/ui/table/` the table screen's pieces (chip piles in `Chips.tsx`). Colors are tokens in `src/index.css`; use them, not raw hex. `src/store/app.ts` Zustand store.
- `src/db/` Dexie schema (versioned), backup/export, table-pack import (merges into existing
  players: adds new players and lines, keeps the owner's edits; `banterReplace` swaps a player's lines).
- `docs/PLAN.md` decisions and phase history.

## Table pack format

`{ "kind": "garage-game/table-pack", "version": 2, "name": "...", "house"?: { "rules": SessionRules, "tableStyle"?: ... }, "profiles": [Profile, ...] }`
(version 1 has no `house`; both load). The app writes packs too: Backup and import → Share your group sends the
group copy (`src/profiles/share.ts`): quirks, moods and banter lines marked `private`, notes, and sliders' own values
where a `shared` value is set stay on the sender's phone. On import the receiver says which player is them
(`settings.selfId`, never seated) and the house rules become their game setup.
See `src/profiles/types.ts` for `Profile`. Sliders 1–10 with confidence low/med/high: loose, aggro,
skill, sticky, bluff, tilt, attention, swagger. Optional: states (moods), quirks, banter by event,
chattiness 0–1, gender 'm' | 'f', adapts, memory 1–10 (low: looks at their cards again, a tell), straddle 0–10 (how keen to straddle).
