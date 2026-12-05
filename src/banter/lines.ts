import type { BanterEvent, Bucket } from '../profiles/types';

import { LEAK_LINES, STOCK } from './stock';

/** Stock lines for players whose sheets have none for an event (text only; see stock.ts for voices). No real names here. */
export const GENERIC: Partial<Record<BanterEvent, string[]>> = Object.fromEntries(
  Object.entries(STOCK).map(([ev, ls]) => [ev, ls!.map((l) => l.text)]),
);

/** What low-skill players blurt out when they bet, which gives their hand away. */
export const LEAK: Partial<Record<Bucket, string[]>> = LEAK_LINES;

/** Other players groaning when someone gets corrected on the rules. */
export const PILE_ON = [
  'Here we go again.', 'Let it go.', 'Can we just play?', 'Every week.', 'Somebody loves this.', 'Do not get them started.', 'Here comes the rulebook.',
  'Oh no. You said the thing.', 'Grab a snack, this takes a while.', 'Not wrong. Just annoying.', 'Can we get a ruling on whether we care?',
  'Somebody laminate the rules already.', 'This is the best part of my week, honestly.', 'Every. Single. Time.', 'You walked right into that.',
  'Classic.', 'There it is.', 'You knew that was coming.', 'Nobody asked, and yet.', 'Is there a quiz after this?', 'Can I fold this conversation?',
];

export type QuickChat = 'needle' | 'compliment' | 'groan' | 'brag' | 'rules' | 'noLook';

export const HERO_LINES: Record<Exclude<QuickChat, 'rules'>, string[]> = {
  noLook: [
    "Haven't even looked.", "Didn't look. Don't need to.", "I'm playing these blind.", 'Cards? What cards?', 'No peeking required.',
    "Haven't looked. Not going to.", 'I like my chances. Whatever they are.',
  ],
  needle: [
    'You sure about that?', 'I can smell the bluff from here.', 'Nice call. Said nobody.', 'That bet looks scared.', 'You bet like you mow: in a hurry.',
    'Is that a bet or a donation?', 'Bold move for someone with that stack.', 'I’ve seen better bets at a church raffle.', 'You always bet that much with nothing?',
    'Your hands are shaking a little.', 'You thinking, or just buffering?', 'That bet has HOA-violation energy.', 'Take your time. It won’t help.',
    'You play like the 540 toll: expensive and pointless.', "I've seen you do that before. Didn't work then either.", 'Did you look at your cards this time?',
    'That is a lot of chips for a maybe.', 'Somebody’s getting brave.', "You're going to regret that tomorrow morning.", 'Cute bet.',
  ],
  compliment: [
    'Nice hand.', 'Well played.', 'Good fold.', 'Respect.', 'You earned that one.', "Can't argue with that.", 'Textbook.', 'Okay, that was slick.',
    'Clean.', 'Good read.', 'I would have done the same.', 'That was a nice bet size.', 'Teach me sometime.', "Didn't see that coming. Nice.",
    'Hats off.', 'That was the right play.', 'Nice laydown.', 'You played that perfectly.',
  ],
  groan: [
    'Ugh.', 'Every time.', 'Unbelievable.', 'Of course.', 'Why do I do this to myself?', 'I need a new hobby.', 'Somebody unplug the river.',
    'This is fine. Everything is fine.', 'There goes the mulch money.', 'Not again.', 'I should have stayed home and cleaned the gutters.',
    'Why is it always the river?', 'Deal me something. Anything.', 'Pain.', 'I’m going to need a bigger cooler of beer.',
  ],
  brag: [
    "Seven-deuce is coming. I can feel it.", 'One of these nights. Seven-deuce.', 'Hand of champions, coming soon.', 'Have your dollar ready. Just in case.',
    'Seven-deuce tonight. Write it down.', 'I’ve been practicing my seven-deuce face.', 'Next seven-deuce I see, I’m playing it.', 'Everybody keep a single handy.',
    "I'm due for a seven-deuce.", 'The seven-deuce knows where I live.',
  ],
};

/** After you win a hand you never looked at. */
export const HERO_BLIND_WIN = [
  "Didn't even look!", 'Never looked. Read it and weep.', 'Eyes closed, chips in.', 'Let me see what I had... oh.', 'Who needs to look?',
];

/** Your 7-2 talk right after a bounty: collecting yours, or paying someone else's. */
export const HERO_BOUNTY = {
  won: [
    'Pay up, everybody. Seven-deuce!', 'Hand of champions. Form a line.', 'One dollar each. Exact change, please.', 'Somebody write this down.',
    'I accept cash, Venmo, and tears.', 'Single file, please.', 'Best hand in poker. Look it up.', 'Who said seven-deuce was bad?',
    "I'm framing one of these dollars.", "That's going in the garage fund.", 'Pay the champ.', 'Thank you, thank you. One at a time.',
  ],
  paid: [
    "Here's your dollar. Frame it.", 'Worst dollar I ever spent.', 'Fine. Take it. Buy yourself something nice.', "I'll get it back. Someday.", 'Unbelievable. Here.',
    'Here. Don’t spend it all at Cook Out.', 'This rule is a crime.', 'Take it before I change my mind.', 'There goes my parking money.',
    'I hate this rule. Here.', 'Enjoy it. Really.', 'Every week. Every single week.',
  ],
};

/**
 * Deliberate misuses of poker terms, for the rules guy to correct. Each has the situation it fits and
 * the words the correction should be about.
 */
export interface Misuse {
  id: string;
  say: string;
  /** Matches the correction line that answers it. */
  topic: RegExp;
}

export const MISUSES: Misuse[] = [
  { id: 'checkraise', say: 'Nice check-raise.', topic: /check-?raise/i },
  { id: 'committed', say: "Well, I'm pot committed now.", topic: /committed/i },
  { id: 'flopturn', say: 'Big flop card, huh?', topic: /flop|turn/i },
  { id: 'string', say: 'String bet!', topic: /string/i },
  { id: 'minraise', say: "That's a raise, right?", topic: /raise|minimum/i },
];
