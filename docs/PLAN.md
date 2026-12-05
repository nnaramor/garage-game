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

7. Garage polish, chips, table talk, instant feedback — done.
   - Look: tried a garage theme (textures, tape labels, tool-chest menu); the owner preferred the original clean look, so it was reverted. The palette is now built around the felt: green-charcoal surfaces, a warm cream accent instead of the old yellow, and muted call (blue) and raise (terracotta) colors. Flat buttons with a gentle press, toggle switches. No rubber-band scrolling, no tap flash, no iOS input zoom; respects reduced motion.
   - The table never resizes mid-hand: the action panel has a fixed height (shorter on short phones), and quick chat, the pegged note and feedback float over the table instead of pushing it.
   - Chips: bets and the pot are drawn as chip piles ($1 white, $5 red, $25 green, $100 black, $500 plum). Bets slide into the pot when a street ends; the pot slides to the winner.
   - Table talk: ~950 stock lines (up from ~95), tagged by voice (terse, loud, grump, nerd, green) so quiet players only say short things. Nobody repeats a line while unused ones remain. Players' own lines are mixed with stock lines in their voice, more when their own list is short; state lines always win (they're tells). New moments: someone goes all-in, the board comes (only players who folded comment, so no free tells), you win a big pot, someone answers table chatter.
   - Instant feedback (Read-check and Open modes, on by default, toggle in the menu): a one-line verdict the moment you act, and the hand's verdicts listed in the end-of-hand summary. Before the flop it uses the opening-range drill's standard by position (tighter against a raise, wider against loose raisers). After the flop, facing a bet, it uses the checkpoint rule (equity against the profiles' ranges vs. the price). Betting first: value vs. bluff by equity, bet size, and who you're up against (bluffing a calling station is called out by name). The range math runs while you think, so acting stays instant.

8. Buzz, bad-spots replay, table memory — done.
   - Haptics (menu toggle, on by default): a tick when the action comes to you, a double buzz on a mistake. Android uses the vibration API. iPhones have none; on iOS 18+ flipping a hidden native switch control gives a haptic tick, but iOS only does that inside a tap, so the mistake buzz works and the turn buzz may not.
   - Each instant-feedback verdict is saved with the hand, along with the verdict every standard alternative would have earned (fold / call or check / bet two-thirds pot or raise to 3x). Drills → "Replay your bad spots" shows each saved mistake again (same cards, same price) and grades a new choice from what was saved, with no re-simulation. A spot retires after two good answers; a miss comes back once at the end of the round.
   - The table remembers the session: wins, big losses, pots lost to you, pots won from you, per player. The second time something happens (then every third, or now and then) someone may say so ("That's twice you've gotten me tonight"), in their voice. Templates are in `MEMORY` in `src/banter/stock.ts`.

9. Two new drills — done.
   - Combo count (`src/drills/combos.ts`): rank three holdings by combos, or count one. Truth is an enumeration over all 1,326 combos minus the cards you can see. Level 0: flop only, board cards removed. Level 1: your hole cards come out too, sometimes a turn. Level 2: hand classes (AK, KQs, JTo, 77–99). The level is carried in the seed (seed % 3), so a review rebuilds the same question. Target 30 seconds.
   - Range filter (`src/drills/rangefilter.ts`): one profiled villain in a random seat, you in the big blind, everyone else folds. The villain's actions are sampled from the villain's own bot policy; you check and call. Step 0 shows the preflop range (13×13 grid) and its shape on the flop, because strong/pair/draw/air only mean something on a board. Then at each postflop villain action you adjust four sliders from where the range stood, and the truth is `inferRange` on the hand so far: the real policy run backwards, 7-2 swagger and bet-size noise marginalized, renormalized. Score: mean absolute error per group, averaged over steps (tolerance 0.15 → 0.11 → 0.075); the worst step is tagged. The summary replays the identical line for a tight-passive player and a calling station.
   - The villain is carried in the seed (seed % number of villains, sorted by id), and fresh seeds are weighted toward players you've misread in "player" answers. Adding or removing a player shifts which villain an old review seed points to; it still builds a valid item.
   - Note on "never bluffs": with sliders alone the bot keeps a small bluffing frequency (bluff 1 is not zero). A player who truly never bluffs needs a quirk ("only raise with" made hands on the river); with one, the inferred range has exactly zero air after a river bet.

10. Season mode, step 1 of 3: tourney nights — done.
   - Fun nights (pick anyone, cash game) are unchanged. Tourney nights are a separate mode from the home screen.
   - A season is 12 nights (January–December). Each night: you, 6 regulars from a seeded rotation that keeps everyone's night count within one of each other, and 2 strangers (not on the standings). Regulars are your real players (no stand-ins, strangers or special guests); with fewer than 6, stand-ins fill in.
   - Each night is a $200 single-table freezeout with a $10 rake on top: blinds 1/2 rising every 12 hands through 20 levels (to 100/200), no rebuys, a felted player is out. It plays until one player has every chip, ends after level 20, or you end it; everyone still in cashes out their stack. Net = cash-out − $210. The 7-2 bounty still applies, paid in chips.
   - If you bust, the rest of the night plays out instantly (about 15 ms a night) so everyone's net counts.
   - Standings: everyone's total net, you included; the top 8 make the final table. Rake pool: about $1,080 a season, half to the season winner and half to the final-table winner (all of it to one player who wins both).
   - Short stacks: in tournaments only, at 12 big blinds or less (the smaller of your stack and the biggest that can call) the bots shove or fold first in, and call, re-shove or fold facing a raise. Width depends on depth, seat and price, then looseness, aggression, stickiness and skill. It's inside `policy()`, so range reading sees it; probabilities are smooth so no hand is ever ruled out completely. Simulated: nights run a median of about 180 hands; about 1 in 15 reaches the level-20 cap.
   - Hand records now store their blinds (older ones were all $1/$2) and a tournament flag, so replays and the post-session review are right for tourney hands.
   - Step 2, the final table — done. After 12 nights the top 8 on the standings play one more freezeout, for the trip only: no buy-in, no rake, no 7-2 bounty, 200 chips each, same blinds; it never touches lifetime money (also skipped when the app settles sessions on launch). If it reaches level 20, or you end it early, the chip leader wins; equal stacks go to the higher season standing. If you didn't make the top 8 it plays out without you (`noHero` on the controller). Prize: half the rake pool to the season winner (top of the standings), half to the final-table winner, all of it to one player who wins both; your share is saved on the season as your casino buy-in. Starting a new season keeps the old one under `seasonHistory`.
   - Step 3, the casino — done (`src/casino/casino.ts`). Your share of the prize is the entry: $540 buys the Daily Deepstack (36 players, 20,000 chips, 12% fee, top 5 paid), $1,080 the Weekend Main Event (54 players, 30,000 chips, 10% fee, top 9 paid). Blinds 100/200 rising every 10 hands; no antes (the engine has none, so the blinds climb a little faster). The field is generated strangers with made-up names (first name and last initial), tougher than the garage's neighbors (more TAGs and rocks), in card-room style; an unlocked special guest joins the field. You play your table; after each of your hands every other table plays one, busted players get their places, and tables break (never yours) and rebalance to within two players, down to a final table of nine. If you bust or leave, the rest plays out instantly. The payout goes to lifetime money (the entry came from the pot, so busting costs nothing). Casino hands are marked as chips and left out of money stats; amounts on the table show as chips, not dollars. The bots don't change their play near the money.

11. All-in run-outs — done. When nobody can act any more, the engine deals the rest of the board at once; the table now deals it one street at a time (about 1.6× the bot speed, at least 0.9 s a street), with the all-in hands face up and each player's chance to win on their seat, updated as each card lands. The result (winner, chips to the winner, end-of-hand banter, the summary, the top-bar net, auto-deal) waits for the river. "Skip to the result" ends it early. `src/ui/table/runout.ts`.

12. Short-handed play — done. Bots ignored table size: heads-up they played fewer hands than at a full table (34% vs 38%) and folded a pair to a bet 39% of the time. Now, as the number of players dealt in drops below 6, preflop ranges widen (up to about 2.6× heads-up), and after the flop made hands and draws fold less, value-bet more, and count as more equity when weighing the price. Skilled players adjust fully, others about two-thirds. Measured in bot-only games: heads-up 47% of hands played (the big blind checking a limp doesn't count), pair folds 20%; 6–9 players unchanged.

13. Resume after the app is closed — done. After every hand (and at the start of every game) the game in progress is saved to `settings.resume`: the controller's setup (with the seed it used) plus everything that changed (stacks, button, hand number, bust order, bot moods and drift, reads, stats, the session record), and at the casino every table, the field, finishing places and the random state for table moves. `GameController.restore` rebuilds from the setup and puts it all back; `CasinoRun.restore` does the same per table. Because the deck and the bots' choices are seeded by hand number, an interrupted hand is dealt again exactly, and the bots act the same if you do (tested: restored games and events play out identically). On launch the home screen offers "Resume: …" (and "End it here instead": fun and tourney nights cash out as they stand, the final table goes to the chip leader, the casino plays out without you). The launch check that settles unfinished sessions skips the one you can resume. Fixed along the way: a tourney night the app was closed in used to be charged to lifetime money without being recorded in the season, so that month came up again; such nights are now recorded as they stood.

14. Peek mode — done (`src/bots/peek.ts`, `src/ui/table/PeekCards.tsx`, `src/training/peeks.ts`, `src/coach/tells.ts`). A menu setting. Your cards stay face down; press and hold Look to see them (also in a checkpoint). Letting go, a cancelled touch or leaving the app turns them back over. Each press is one look.
   - Who sees it: looks before the flop are free (everyone looks once). After the flop, every other player at the table, folded ones included, may catch each look: about 1 in 10 at attention 1, 1 in 3 at 5, 2 in 3 at 10, and never while dozing or on the phone. The rolls come from their own seed (`botSeed` + look number), so looking never changes the deck or the bots' dice; a look that tells nobody anything leaves the hand exactly as it would have played (tested).
   - What it means: only a look right after a scary card counts (`scareOf`: the street that brought a third card of a suit, a pair on the board, or three cards within five ranks). Each bot holds a belief from -1 ("didn't make it") to +1 ("made it"), starting from skill: beginners believe the look, sharp players read the opposite (you'd remember being suited), the middle ignores it. A belief past ±0.25 is a read. When you show your cards at the end, bots that caught a scary-card look and have skill 5+ and attention 4+ move halfway toward what you really held (`hadIt`); beginners never revise. The belief is saved with the bot's reads, so it lasts the session and survives a resume.
   - How it plays: after the look, a bot with "made it" bets middling hands and bluffs less, and folds more of its thin value to your bet; one with "missed it" bets and bluffs more and calls you down lighter. It's inside `policy()` as `Spot.peek`.
   - You can see who caught you: an eye on their seat for the rest of the hand. That keeps range reading exact: `inferRange` takes `extrasAt` (extras by action index), so a read applies only to actions after the look. Hand records store the looks and who caught them (`peeks`, `peekMode`), plus which bots had you down as a draw-chaser (`drawReads`), so the post-session review reads ranges the way the live game played them. This also fixed a gap: the review used to ignore the draw-chaser read.
   - On by default. Phones that had already saved it off get it switched on once; after you set it yourself in the menu (`peekModeChosen`), your choice sticks. Instant feedback is unchanged in peek mode (the owner's call: a preflop verdict can name your hand class, and that's fine).
   - The Look button sits at the right end of the action panel, away from the cards on the left, so your thumb doesn't cover what you're looking at (holding the cards themselves works too). Checkpoints get a small Look button beside the board.
   - Table talk: a new `heroPeek` event ("Forget what you had?"). Only players who caught the look and don't read it as a miss say anything; the sharp ones keep it to themselves.
   - The leak report checks your own habit: over peek-mode hands, how often you looked again after a scary card when you had the hand it makes against when you didn't. A gap of 25 points or more (with at least 4 and 6 spots) is reported as a tell.
   - Bots that peek: a profile's `memory` (1–10; unset, it's worked out from attention and skill, about 2 + 0.4 × each). As each flop, turn and river comes, every bot still in the hand with chips behind may look at its cards again: 0.85 × ((10 − memory) / 9)^1.3 when the card might have helped it (one of the scary suit, the rank that paired, a hole card in a five-rank window that now holds three board cards), an eighth of that when the card is scary but not for it, and a sixteenth on a calm card. Never while dozing. Rolled from its own seed (`botSeed` + board size) and never fed into its decisions, so it's purely a tell (tested: everyone at memory 10 and everyone at memory 2 play identical hands). In simulation a card connects with about 20% of hands, but 75–80% of second looks come from those hands. Forgetful placeholders look on 8–10% of streets, sharp ones about 1%.
   - You see it as a "peek" tag on the seat for that street and a line in the recent-action list ("… looks at his cards again", with the right pronoun). If that player shows down, the summary says what they held when they looked ("…when the turn brought a third heart. She held Q♥ Q♦: one heart."), so you learn whose looks mean something. Hand records keep them (`botPeeks`). The profile editor has a "Remembers their cards" setting; a pack's `memory` fills in for an existing player only if the owner hasn't set one.

`scripts/profile-report.ts` simulates the bots and prints how each profile actually plays (VPIP, PFR, aggression, win rate).

## Privacy: the table pack

The repo and the deployed site are public. No real player names or reads live in the code.
The app ships with placeholder players. The real roster is a "table pack" JSON file imported
once on the phone, stored only in IndexedDB, and included in the user's backup export.
