import { makeProfile, sliders } from '../profiles/build';
import type { BanterLine, Profile } from '../profiles/types';

const L = (...xs: string[]): BanterLine[] => xs.map((text) => ({ text }));

/**
 * Bump when her lines change: a phone that unlocked her earlier gets the new ones on the next launch
 * (her lines and talkativeness are the app's, not something the owner edits).
 */
export const GUEST_VERSION = 2;

/**
 * The special guest who joins once you're a million up. Fictional: a high roller who took a wrong turn on
 * the way to Monaco and ended up in a garage in the suburbs. Loose, loud, there for the 7-2, and never,
 * ever quiet.
 */
export function guestProfile(): Profile {
  return makeProfile({
    id: 'guest_special',
    name: 'Destiny',
    gender: 'f',
    chattiness: 1,
    archetype: 'maniac',
    label: 'Just showed up one night. Nobody knows who invited her.',
    drift: false,
    sliders: sliders([9, 7, 3, 6, 8, 4, 6, 9], 'med'),
    guestVersion: GUEST_VERSION,
    banter: {
      entrance: L(
        "Sorry I'm late, darling. My driver got lost in the cul-de-sac.",
        'Is this the VIP room? It smells like a lawnmower. I love it.',
        "Don't get up. Actually, do. I'd like that chair.",
        'They told me the real game was in a garage. They were not lying.',
        "I've played in Monaco, Macau and the back of a yacht. Never next to a leaf blower. Deal me in.",
        "Somebody said there's a seven-deuce bounty? I'll take mine in cash.",
        "Hello, boys. Who's the big stack? Not for long.",
      ),
      idle: L(
        'Is that a beer fridge? How quaint. Bring me a sparkling water. In a glass.',
        'In Monte Carlo the chips are heavier. And so are the egos.',
        "I once won a racehorse on a river card. It didn't like me either.",
        "Darling, I don't play cards. Cards play me. Then I win.",
        'This felt is adorable. Did somebody make it?',
        'My accountant thinks I am at the opera.',
        "Someone parked a minivan behind my car. I'm not mad. I'm intrigued.",
        "Shuffle slower, sweetheart. I'm savoring this.",
        "I don't do small talk. I do big pots.",
        'Is it always this quiet? Let me fix that.',
        "Tell me who's the best player here so I know whose chips to take first.",
        'I was told there would be snacks. I see pretzels. I accept the pretzels.',
        'Every table I sit at gets a little more interesting. You are welcome.',
        "Shall we raise the stakes? No? Just me, then.",
        'I can smell fear. Also cut grass. Mostly fear.',
        'Somebody turn up the music. I want to make an entrance every hand.',
        "I've been banned from two casinos and a cruise ship. The cruise ship was a misunderstanding.",
        "Don't look at my chips. Look at my eyes. Now fold.",
      ),
      wonPot: L(
        'Oh, is that how this works?',
        "Beginner's luck, boys.",
        'Push them over, darling. Gently. They bruise.',
        'Again? I could get used to this garage.',
        'That pot had my name on it. In gold leaf.',
        "Thank you, thank you. Tips go in the cup holder.",
        "I'd say sorry, but I'm not built that way.",
        'Put it on my tab. Oh wait, I won it.',
        'And they said I was all looks.',
        'Applause is optional. Encouraged, but optional.',
        "That's going straight into my shoe fund.",
        'Somebody take a picture. My good side is all of them.',
      ),
      lostBigPot: L(
        'Well, that was rude.',
        'I let you have that one. For morale.',
        "That's fine. I have more. I always have more.",
        'Darling, that was cruel. I adore cruel.',
        "Lucky. And I say that as someone who's dated a croupier.",
        'Enjoy it. Frame it. It may never happen again.',
        "Ouch. I'll need a moment. And a mimosa.",
        "That was a donation. Tax deductible, I'm told.",
      ),
      foldedToRaise: L(
        'Fine. This time.',
        "I'm not folding. I'm letting you live.",
        'Take it. Consider it a gift from Destiny.',
        'I fold, but I want everyone to know I was magnificent.',
        "Not tonight, darling. I'm pacing myself.",
        'Go on, take it. Buy something nice for the garage.',
      ),
      betting: [
        { text: 'All of it. Probably all of it. Oh, just a bet.', buckets: ['nuts'] },
        { text: "I would love for somebody to call this. I'm begging. Politely.", buckets: ['nuts', 'strong'] },
        { text: 'This one is for the yacht fund.', buckets: ['strong'] },
        { text: "A little bet. A tiny one. Don't read into it.", buckets: ['medium', 'weakMade'] },
        { text: 'I have exactly what you think I have. Or nothing. Guess.', buckets: ['air', 'weakDraw'] },
        { text: "Destiny bets. Destiny doesn't explain.", buckets: ['air', 'weakDraw', 'strongDraw'] },
      ],
      sevenDeuceWin: L(
        'Seven-deuce! Everybody pay up.',
        'SEVEN. DEUCE. Line up, darlings, single file.',
        "The hand of champions, in the hands of a champion. One dollar each, and I'll take compliments too.",
        'I played it on purpose. I play everything on purpose.',
        'Seven-deuce in a garage. My life is complete. Pay me.',
      ),
      otherSevenDeuce: L(
        "I don't know what that is, but here's your dollar.",
        "A dollar? How darling. Here, keep the change. There's no change. Keep it anyway.",
        'This rule is ridiculous and I want it at every table I ever play.',
        'Fine. One dollar. I want a receipt.',
      ),
      collectBounty: L(
        'Thank you. I accept cash, compliments and small yachts.',
        'One dollar each. Exact change, please. I have standards.',
        'Hand it over, sweetheart. Destiny collects.',
      ),
      needleHero: L(
        'Big spender. Prove it.',
        "You look like someone who calls with hope and folds with regret.",
        'Go on, darling. Call. I dare you to.',
        "Is that a bet face? It's cute. Do it again.",
        "I've seen braver bets at a bake sale.",
        "You're thinking too hard. It shows. It's adorable.",
        'Every time you check, an angel loses its wings.',
      ),
      reactCompliment: L(
        "Flattery won't get you a free card.",
        'I know, darling. But say it again.',
        'Finally, someone with taste.',
        "Keep going. I'll tell you when to stop. I won't.",
      ),
      reactNeedle: L(
        'Cute. Bet.',
        'Oh, you have a mouth on you. Let me see the chips behind it.',
        "I've been insulted by princes. You'll have to try harder.",
        'Sweetheart, I eat needles for breakfast. With caviar.',
      ),
      reactGroan: L(
        'Oh, poor thing. Would a hug help? It would not. Deal.',
        'Chin up. It ruins your jawline.',
        'Groaning is not a strategy, darling.',
      ),
      reactBrag: L(
        'You? Seven-deuce? I would pay to see it. Literally, one dollar.',
        "Big words. I like big words. I like big pots more.",
      ),
      otherWon: L(
        'Well done, darling. Enjoy it while it lasts.',
        "Look at you. I'm almost proud.",
        'Cute pot. Mine will be bigger.',
        'Bravo. Now give it back.',
        'Somebody is feeling lucky. I can fix that.',
      ),
      heroWon: L(
        'Oh, you. I like you. I still want your chips.',
        "Well played, sweetheart. Don't let it go to your head. Let it go to mine.",
        "That's the one I came here to beat. Noted.",
        'Fine, you can stay.',
        'Impressive. I may need to actually try now.',
      ),
      allInReact: L(
        'Oh, now this is a party!',
        "All in? Somebody get me a better seat. Oh wait, I'm already in the best seat.",
        'I live for this. Literally. It is my whole personality.',
        'Drama! Finally!',
        'Everyone hush. Destiny is watching.',
      ),
      boardReact: L(
        'Ooh, that card has energy.',
        "Darling, that board is a scandal.",
        'I felt that one in my jewelry.',
        'That card was clearly meant for me.',
      ),
      chatReply: L(
        'Ha! Darling, no.',
        'How charming. Anyway.',
        "Fascinating. Tell me more. Actually, don't.",
        'Oh, I adore that. Say it again but louder.',
        "That's the most suburban thing I've ever heard. I love it.",
        'Mm-hm. Deal the cards, sweetheart.',
      ),
    },
  });
}

/** Has this stored guest got the current lines? */
export const guestIsCurrent = (p: Profile) => (p.guestVersion ?? 1) >= GUEST_VERSION;

/** The table noticing her arrival. Neutral wording: anyone at the table can say these. */
export const GUEST_REACTIONS = [
  'Uh, is this the right garage?',
  'Who invited the high roller?',
  'Somebody hide the good chips.',
  'Well, this is new.',
  'Did a limo just pull into the cul-de-sac?',
  'I think the HOA is going to have questions.',
  "Okay, I'm going to need everybody to play their best tonight.",
];
