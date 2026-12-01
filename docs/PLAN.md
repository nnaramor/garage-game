# Garage Game — plan and decisions

The full spec is the original build prompt. This file records what was decided on top of it.

## Decisions

- **Hidden drift on reads.** Each session, a bot's real sliders are drawn near the profile values, scaled by confidence: low ±1, medium ±0.5, high exact. Revealed in the session report. Per-profile toggle. The random neighbor is fully hidden.
- **Hero tracking starts in Phase 2** (data only). Adaptation, the hero sheet and the "pegged" indicator ship in Phase 3. Mirror seat in Phase 5.
- **7-2 bounty:** a chopped pot still pays; a side-pot win pays; two 7-2s in a chop each collect from everyone (they cancel each other out); a felted payer owes it out of the rebuy; bots always show to claim.
- **Hosting:** GitHub Pages via Actions (tests must pass before deploy): https://nnaramor.github.io/garage-game/
- **Bot time is counted in hands**, not minutes. Deck and bot decisions use separate seeds.
- **Villain ranges at checkpoints come from the bot's own policy**, run backwards over all combos after each action.
- **Outs are always computed by the engine** (`countOuts`), never estimated. (The first mockup said 9 outs for A♥7♥ vs K♣T♦ on K♥9♥4♣2♠; the engine says 12, since the aces count too.)
- **Four-color deck** by default. Physical tells (a player dozing off, a player on their phone) are visible; mental states (tilt) are not, except in Open mode.
- **Positions:** seat chips always show the position, color-coded by group. A standard reference range per position, coaching when hero opens well outside it, stats by position, a lesson and a drill (moved earlier than Phase 6).

## Checkpoints and teaching method

- 1–3 questions per checkpoint, varied. Selection is weighted toward the skills scored worst, never the same set twice in a row.
- Answers are timed. Speed counts toward the score only after a skill is ~80% accurate; then the target time shrinks while accuracy holds.
- Coaching fades: full working while learning a skill, just the number once reliable, full working again on a slip.
- Tolerance tightens with skill (±5 → ±3 → ±2), still counted correct at the current level.
- Drill items use spaced repetition (missed items come back soon, mastered ones rarely).

## Code layout

```
src/engine/   cards, rng, evaluator, hand (betting state machine, pots, showdown, 7-2), session (rebuys, button, debts)
src/equity/   combos + range notation, equity (exact + Monte Carlo), outs, worker, client
src/demo/     Phase 1 engine check page
tests/        Vitest
```

## Phase status

1. Engine — done.
2. Playable table — done: roster, Blind and Open modes, bots from profiles (ranges, buckets, states, quirks, drift), results, backup and table-pack import, installable offline PWA.
3. Checkpoints, coaching, reveal, range overlay, accuracy tracking; hero sheet and bot adaptation — done.
   - Checkpoints run after the flop only. What you could know (outs, pot odds, equity vs his range, range shape) is graded right away; his actual cards appear when the hand ends, so the rest of the hand isn't spoiled.
   - Outs are graded against draw outs (cards that make a straight or better), countable without seeing his hand. The end-of-hand look-back shows the true outs against his actual hand.
   - Villain ranges come from `src/bots/inverse.ts`: replay the hand and weight every combo by the profile's probability of each action and bet size.
   - Never put real player names in code, tests, docs or commit messages. They live only in the table pack.
4. Banter — done. Lines come from the profile (filtered by state, and by hand strength when tagged), with stock lines as a fallback. Low-skill players leak hand strength when they bet; skilled players never talk about their hand. Quick chat: needle, compliment, groan, 7-2 brag, and "rules talk": a deliberate misuse picked to fit the moment, which any player with correctTerm lines corrects every time, numbered, with occasional pile-ons.
   - End-of-session assessment re-checks every bet faced after the flop against profile ranges; lifetime bankroll (sock drawer → bank → house → game over).
   - Hardening: table screen split into src/ui/table, crash screen, Playwright smoke tests in CI gate the deploy.
5. Profile editor, log a real hand, luck ledger, mirror seat, keep-a-neighbor — done. Profile edits record slider/type changes in history; real-hand logs suggest one-step nudges (or more confidence when they agree with your read) and change nothing until accepted.
6. Drills, hand history replay, leak report — done.
   - Drills: outs flash, pot odds flash, the nuts, what beats me, range vs. board (your real players' profile ranges), open or fold by position, plus a positions lesson. Items come from seeds; misses return through a small Leitner queue (3, 8, 20 items later) stored in settings.
   - Hand history: filters (opponent, your position, won/lost, 7-2, missed checkpoint) and step-through replay with every card revealable.
   - Leak report: weakest skills, misses by board texture, which way you lean on outs, pot odds and equity, per-player range-read bias (e.g. overestimating bluffs) and mood misreads, and bad calls vs. bad folds across sessions.

`scripts/profile-report.ts` simulates the bots and prints how each profile actually plays (VPIP, PFR, aggression, win rate).

## Privacy: the table pack

The repo and the deployed site are public. No real player names or reads live in the code.
The app ships with placeholder players. The real roster is a "table pack" JSON file imported
once on the phone, stored only in IndexedDB, and included in the user's backup export.
