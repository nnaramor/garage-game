import type { BanterEvent, Bucket } from '../profiles/types';

/** Stock lines for players whose sheets have none for an event. No real names here: those live in table packs. */
export const GENERIC: Partial<Record<BanterEvent, string[]>> = {
  wonPot: ['Ship it.', "I'll take that.", 'Thank you, thank you.', 'Come to papa.'],
  lostBigPot: ['Unreal.', 'Of course.', 'Every time.', "That's poker, I guess."],
  foldedToRaise: ['Not this time.', 'Too rich for me.', 'Fine. Take it.'],
  sevenDeuceWin: ['SEVEN. DEUCE. Pay up, everybody.', "Hand of champions. Everybody owes me a buck.", 'Show me the money. All of it. One dollar each.'],
  otherSevenDeuce: ['Every time. Here.', 'Unbelievable. Take your dollar.', "I'm putting that in my diary."],
  beingBluffed: ["I'll keep you honest.", 'Thought so.'],
  needleHero: ['You gonna chase that too?', 'Somebody likes their draws.', "Let's see if it comes."],
  reactNeedle: ['Talk is cheap. Bet.', 'Keep talking.', 'Says the guy who chases everything.'],
  reactCompliment: ['Thanks.', 'I know.', 'Appreciate it.'],
  reactGroan: ['Ha.', "Don't cry about it.", 'Rough one.'],
  reactBrag: ['Show me the 7-2 first.', 'Big talk.', 'Sure you will.'],
  otherWon: ['Nice hand.', 'Good one.', 'Sheesh.'],
  collectBounty: ['Thank you kindly.', 'Pleasure doing business.', 'Keep them coming.', 'Best dollar you ever spent.'],
  idle: ['Whose deal is it?', 'Anybody need a drink?', "I'm just here for the snacks.", 'Shuffle up.', 'What time is it?'],
};

/** What low-skill players blurt out when they bet, which gives their hand away. */
export const LEAK: Partial<Record<Bucket, string[]>> = {
  nuts: ["I'm gonna need you to call this.", 'You sure you want to stick around?', 'Go ahead. Call.'],
  strong: ['I like my hand.', 'Bet. A real bet.', "Let's make it interesting."],
  medium: ['Eh. Bet, I guess.'],
  air: ['Uh… bet.', "I'll just put this out here.", 'Bet. Probably.'],
  weakDraw: ['Uh… bet.'],
};

/** Other players groaning when someone gets corrected on the rules. */
export const PILE_ON = ['Here we go again.', 'Let it go.', 'Can we just play?', 'Every week.', 'Somebody loves this.'];

export type QuickChat = 'needle' | 'compliment' | 'groan' | 'brag' | 'rules';

export const HERO_LINES: Record<Exclude<QuickChat, 'rules'>, string[]> = {
  needle: ['You sure about that?', 'I can smell the bluff from here.', 'Nice call. Said nobody.', 'That bet looks scared.'],
  compliment: ['Nice hand.', 'Well played.', 'Good fold.', 'Respect.'],
  groan: ['Ugh.', 'Every time.', 'Unbelievable.', 'Of course.'],
  brag: ["Seven-deuce is coming. I can feel it.", 'One of these nights. Seven-deuce.', 'Hand of champions, coming soon.'],
};

/** Your 7-2 talk right after a bounty: collecting yours, or paying someone else's. */
export const HERO_BOUNTY = {
  won: ['Pay up, everybody. Seven-deuce!', 'Hand of champions. Form a line.', 'One dollar each. Exact change, please.', 'Somebody write this down.'],
  paid: ["Here's your dollar. Frame it.", 'Worst dollar I ever spent.', 'Fine. Take it. Buy yourself something nice.', "I'll get it back. Someday.", 'Unbelievable. Here.'],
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
