import type { BanterEvent } from '../profiles/types';

/**
 * Stock table talk, used when a player's own sheet runs thin, and mixed in now and then so nobody repeats themselves.
 * No real names here: those live in table packs.
 *
 * A line can carry a voice tag ("loud|…"), so it only comes out of players who talk that way:
 *   terse  quiet players (these are short on purpose)
 *   loud   the big talkers
 *   grump  tilters and grouches
 *   nerd   the rules-and-numbers crowd
 *   green  new or low-skill players
 * Untagged lines fit anyone (quiet players only get the short ones).
 */
export type Tone = 'terse' | 'loud' | 'grump' | 'nerd' | 'green';
export interface StockLine { text: string; tone?: Tone }

const parse = (xs: string[]): StockLine[] =>
  xs.map((x) => {
    const m = /^(terse|loud|grump|nerd|green)\|(.*)$/.exec(x);
    return m ? { tone: m[1] as Tone, text: m[2] } : { text: x };
  });

export const STOCK: Partial<Record<BanterEvent, StockLine[]>> = {
  wonPot: parse([
    'Ship it.', "I'll take that.", 'Thank you, thank you.', 'Come to papa.', 'Stack it up.', "Don't mind if I do.",
    'Read you like a menu.', 'That one goes in the scrapbook.', 'Pushing those my way, please.', 'Gas money.',
    'That pays for the pizza.', 'Pine straw money, right there.', "I'll put this toward the HOA dues.", 'Thanks for the donation.',
    'Like taking candy from a neighbor.', 'Easy game.', "Don't tell anybody at home. Or do, it's a win.", "That's going in the college fund.",
    'Sometimes the cards just love you.', 'I had a feeling about that one.', 'Good things happen to patient people.',
    'Card dead for an hour, then that.', 'And that, folks, is a value bet.', 'Paid off. Love it.',
    'Somebody grab me a drink, I earned it.', "I'll allow it.", 'Thank you, river.', 'Whole new ballgame.',
    'Chips, come home.', "That's a Bojangles box, right there.", "That's the Costco run paid for.",
    'Tell the people back in Apex.', 'Big Friday energy.', "I'll stack these neat. I'm a neat person.",
    'loud|LET’S GO!', 'loud|Who wants some more?', 'loud|Somebody call the newspaper!', 'loud|Taking it all home tonight!',
    'loud|Did you see that? Did everybody see that?', 'loud|That is how we do it in the garage!', 'loud|Woo! Somebody hold me back.',
    'loud|I could do this all night. I might!', 'loud|Hey, write that one down!',
    'terse|Mine.', 'terse|Thanks.', 'terse|Good.', 'terse|Yep.', 'terse|Ok.', 'terse|Nice.',
    'grump|About time.', 'grump|Finally.', "grump|Don't get used to it.", 'grump|Once a night. Like clockwork.', 'grump|Took long enough.',
    'nerd|Positive expected value, realized.', 'nerd|The math checks out.', 'nerd|That was the correct line, for the record.', 'nerd|Variance owed me that one.',
    "green|Wait, I won? Cool.", 'green|Is that mine? Is that all mine?', 'green|I think I did it right!', 'green|Beginner’s luck is a real thing.',
    "That's a mortgage payment. A small one.", 'Somebody tell the HOA I can afford the fine now.', 'Patience. Pays.', 'Exactly how I drew it up.', 'Back in business.', "I'll take that, and a bag of pretzels.", 'The chips missed me.', 'Momentum.', 'That felt good. Do it again.', 'Retirement fund thanks you.', 'Sock drawer is growing.', 'terse|Good.', 'terse|There.', 'loud|Who wants to run it back?', 'grump|Doesn’t make up for earlier.',
  ]),
  lostBigPot: parse([
    'Unreal.', 'Of course.', 'Every time.', "That's poker, I guess.", 'Well, there goes the mulch budget.', 'Ouch.',
    'That one stings.', 'I need a minute.', 'Somebody hug me.', 'Who shuffled that?', 'You had it. I knew it.',
    'Ran into a buzzsaw.', 'Brutal.', 'I would like a refund.', 'That one goes in the bad-beat journal.', 'Cool. Cool cool cool.',
    'I hate it here. Deal me in.', 'There goes my gas money.', "Don't tell anybody at home.", 'That was my beer money.',
    "That was supposed to be my Wegmans run.", 'I should have mowed the lawn tonight instead.', 'Not my night.', 'Big swing. Wrong direction.',
    'Right idea, wrong cards.', "Can't win 'em all. Can I win one?", 'Fine. FINE.', 'The poker gods hate me personally.',
    'loud|ARE YOU KIDDING ME?', 'loud|Somebody check that deck!', 'loud|No way. NO WAY.', 'loud|I want a recount!',
    'loud|That river owes me an apology!',
    'terse|Ugh.', 'terse|Wow.', 'terse|Nice hand.', 'terse|Sure.', 'terse|Next.',
    'grump|Every. Single. Week.', 'grump|Love that for me.', 'grump|Fantastic.', 'grump|Perfect. Great.', "grump|I'm going home. I'm not going home.",
    'grump|This deck has it out for me.',
    'nerd|That was a coin flip I was ahead in. Noted.', 'nerd|Statistically, that should not happen this often.', 'nerd|I was a big favorite on the turn. Just so everyone knows.',
    'green|I thought that was good!', 'green|Wait, what did you have?', 'green|How does that beat me?', 'green|Can somebody explain what happened?',
    'That was the grocery money.', 'I need to rethink some things.', 'Pain. Just pain.', 'Okay, deep breath.', 'Somebody deal before I think about it.', 'And the tool chest takes another hit.', 'My lucky chip is fired.', 'Respect. Ouch, but respect.', 'There goes the lawn service budget.', 'terse|Rough.', 'terse|Ow.', 'loud|I WAS SO CLOSE!', 'grump|Classic.', 'nerd|Process good. Result bad. Moving on.',
  ]),
  foldedToRaise: parse([
    'Not this time.', 'Too rich for me.', 'Fine. Take it.', "I'll let you have that one.", 'You can have it.', 'Nope.',
    "I know when I'm beat. Sometimes.", 'Discretion. Valor. Something.', 'Live to fight another hand.', 'I fold, but I want you to know I hate it.',
    'Enjoy it.', "That's a you pot.", "I'll be back.", "Fold. Don't tell me if you had it.", 'Show me? No? Fine.',
    'Nice bet. Very convincing.', 'Not worth it.', 'Saving myself for a real hand.', 'Out.', 'Take it, buy yourself something nice.',
    'loud|Okay, okay! You win this round!', 'loud|Fine! But I had something!', 'loud|You got lucky I folded!',
    'terse|Fold.', 'terse|Out.', 'terse|Nah.', 'terse|Pass.',
    'grump|Whatever.', 'grump|Sure. Of course.', 'grump|Every time I have something.',
    'nerd|Not enough equity. Fold.', 'nerd|The price is wrong.', 'nerd|Correct fold. I will not be taking questions.',
    'green|Is folding good here? I fold.', "green|I'm out. I think that's right?",
    'Got me.', "I'll get the next one.", 'Run along.', 'Have fun with that.', "That bet's too good to call.", 'Smart bet. Annoying, but smart.', 'Not tonight, chief.', 'I folded better hands than this yesterday.', 'terse|No.', 'loud|You win! This time!',
  ]),
  sevenDeuceWin: parse([
    'SEVEN. DEUCE. Pay up, everybody.', 'Hand of champions. Everybody owes me a buck.', 'Show me the money. All of it. One dollar each.',
    'Seven-deuce! Form a line.', 'You know I had to.', 'Worst hand in poker. Best hand in the garage.', "That's the house rule, folks. Dollar each.",
    'Seven-deuce never loses. Statistically false. Spiritually true.', 'Frame it. Hang it on the pegboard.', 'Everybody reach in your wallet.',
    "I've been waiting all night for that.", 'Bow down to the seven-deuce.', 'Single dollars only, please.',
    'loud|SEVEN DEUCE, BABY!', 'loud|Somebody take a picture!', 'loud|Pay up! Pay up! Pay up!',
    'terse|7-2. Pay up.', 'terse|Dollar each.',
    'nerd|Per the house rule, everyone owes me one dollar.', 'green|Wait, seven-two gets paid? Pay me!',
  ]),
  otherSevenDeuce: parse([
    'Every time. Here.', 'Unbelievable. Take your dollar.', "I'm putting that in my diary.", 'Here. Choke on it.', 'This rule is a scam.',
    'Who invented this rule?', 'Fine. One dollar.', 'You played seven-deuce on purpose?', "That's the last dollar I had for the vending machine.",
    'I want it on record that I hate this.', 'Here. Go buy a lottery ticket.', 'I fold better hands than that.', 'That hand should be illegal in Wake County.',
    'Have your dollar. Have it.', 'Every week somebody pulls this.',
    'loud|NO! Not again!', 'loud|Take it! Just take it!',
    'terse|Here.', 'terse|Ugh. Here.',
    'grump|Love paying for this.', 'grump|Great rule. Love this rule.',
    'nerd|That rule is not in any rulebook.', 'nerd|The expected value of that rule is offensive.',
    'green|Do I have to pay too? Okay.',
    'I’m starting a petition against this rule.', 'Fine, but I’m complaining about it all week.', 'My wallet just sighed.', 'Next one’s mine.', 'There goes the vending machine money.', 'terse|Fine.',
  ]),
  beingBluffed: parse([
    "I'll keep you honest.", 'Thought so.', 'Nice try.', 'I smelled it from here.', 'Caught one.', 'Not today.',
    'You bet like someone with nothing.', 'Your hands were shaking.', "Gotta pay to see 'em. Glad I did.", 'Busted.',
    'I knew it the second you bet.', 'Bold. Wrong, but bold.', 'Try that again sometime.',
    'loud|BUSTED! Everybody see that?', 'loud|Caught red-handed!',
    'terse|Figured.', 'terse|Knew it.', 'terse|Nope.',
    'nerd|Your bet sizing told me everything.', 'nerd|Polarized range, wrong side of it.',
    'That bet smelled funny.', 'Nope. Not today.', 'The table always knows.', 'Too much story, not enough hand.', 'terse|Saw it.',
  ]),
  needleHero: parse([
    'You gonna chase that too?', 'Somebody likes their draws.', "Let's see if it comes.", 'Two cards, big dreams.', 'Go ahead, call. I dare you.',
    "You're not folding that, are you?", 'Plenty of room left on the turn.', 'You look worried.', "Price of poker's going up.",
    'You need a minute? Take a minute.', "I'll wait. I've got all night.", 'Is that a tell or are you just cold?',
    'Feeling lucky?', 'Your move, hotshot.', "You've been calling all night.", 'Think it over.',
    'loud|Come on, put some chips in!', 'loud|Big decision right here!', 'loud|What are you gonna do? Huh?',
    'terse|Your move.', 'terse|Well?', 'terse|Call or fold.',
    'grump|Hurry up.', 'grump|Go on, chase it again.',
    'nerd|You need about thirty percent here. Just saying.', "nerd|I've seen you call this before.",
    'green|Is it your turn? I think it is.',
    'Tick tock.', 'Your cards getting heavy?', 'Thinking about the pot or the snacks?', "Don't overthink it.", 'Go on. I won’t judge. Much.', 'Make me pay.', 'I can wait all night. Everybody at home thinks I’m at the store.', 'Big decision for a small stack.', "That's a lot of thinking for a fold.", 'terse|Tick tock.', 'loud|Let’s see it! Let’s see it!',
  ]),
  reactNeedle: parse([
    'Talk is cheap. Bet.', 'Keep talking.', 'Says the one who chases everything.', 'Ooh, tough talk.', 'Cute.', "I'll remember that.",
    "That's what they all say.", 'Are you done?', "That's rich, coming from you.", 'Bring it.', "I've been needled by better.",
    'You talk a lot for someone down forty.', 'Nice. Now put chips behind it.', "I'm shaking.", 'Write it on a bumper sticker.',
    'loud|Oh, it is ON now!', 'loud|You want some? Come get some!',
    'terse|Ok.', 'terse|Sure.', 'terse|Heh.',
    'grump|Not tonight.', "grump|Don't start.",
    'nerd|Ad hominem. Typical.',
    'green|Wait, was that mean? I think that was mean.',
    'I’ve got thick skin and thin patience.', 'Noted. Ignored.', 'That’s cute. Bet.', 'Says the one who called with jack-four.', 'terse|Ha.',
  ]),
  reactCompliment: parse([
    'Thanks.', 'I know.', 'Appreciate it.', 'Thank you kindly.', "I'll take it.", "Don't get soft on me.", 'Right back at you.',
    'Stop, you’ll make me blush.', "You're just saying that.", 'Flattery gets you nowhere. Maybe a little.', 'Thanks, neighbor.',
    'loud|Somebody finally noticed!', 'loud|Say it louder for the folks in the driveway!',
    'terse|Thanks.', 'terse|Ha. Ok.',
    "grump|Don't patronize me.", 'grump|Yeah, yeah.',
    'nerd|It was a standard play, but thank you.',
    'green|Really? I just did what felt right.',
    'Means a lot. A little.', 'You’re all right yourself.', 'High praise from you.', 'terse|Thx.',
  ]),
  reactGroan: parse([
    'Ha.', "Don't cry about it.", 'Rough one.', 'Shake it off.', "There's always next hand.", 'Rub some dirt on it.',
    'Want a tissue?', "It's just money. Your money, but money.", 'Happens to the best of us. And you.', 'Walk it off.',
    'loud|Somebody get this person a hug!',
    'terse|Ha.', 'terse|Yep.',
    'grump|Join the club.', 'grump|Welcome to my whole night.',
    'nerd|Regression to the mean is coming. Eventually.',
  ]),
  reactBrag: parse([
    'Show me the 7-2 first.', 'Big talk.', 'Sure you will.', "I'll believe it when I see it.", "You've been saying that for weeks.",
    'Seven-deuce is a myth.', 'Somebody wake me when it happens.', 'Bring it. I have my dollar ready.',
    'loud|Oh, here we go again!',
    'terse|Sure.', 'terse|Ok.',
    'nerd|You will get dealt it about once every 221 hands.',
  ]),
  otherWon: parse([
    'Nice hand.', 'Good one.', 'Sheesh.', 'Well played.', 'Somebody’s running hot.', 'Look at that stack.', 'Good for you.',
    'That was a big one.', 'Saw that coming.', 'Get it.', "Didn't see that coming.", 'There it is.', 'Big pot.',
    'You buying the pizza now?', "That's a lot of chips.", 'Scoot some of those my way.', 'Leave some for the rest of us.',
    'Remember us little people.', 'That stack has its own zip code now.',
    'loud|Atta way!', 'loud|Big hand! Big hand!', 'loud|Somebody is on FIRE tonight!',
    'terse|Nice.', 'terse|Wow.', 'terse|Hm.', 'terse|Ok.',
    'grump|Of course.', 'grump|Lucky.', 'grump|Sure, why not.',
    'nerd|Statistically, that was coming.', 'nerd|Expected value says that was fine.',
    'green|How do you all know when to bet?',
    'Somebody’s buying the pizza.', 'Well, look at that.', 'That was clean.', 'Okay, okay.', 'Saw that coming a mile away.', 'Didn’t see that at all.', 'Somebody’s getting comfortable.', 'Pace yourself.', 'Save some for the rest of us.', 'Heater alert.', 'Respect.', 'terse|Huh.', 'terse|Good.', 'loud|Big hand!', 'grump|Must be nice.',
  ]),
  collectBounty: parse([
    'Thank you kindly.', 'Pleasure doing business.', 'Keep them coming.', 'Best dollar you ever spent.', 'Exact change, please.',
    'Put it right here.', 'I accept cash and Venmo.', "That's going in the tip jar.", 'Every dollar counts.', 'Thank you, valued customer.',
    'loud|Pay up, pay up!', 'loud|One dollar! Nobody gets out of it!',
    'terse|Thanks.', 'terse|Yep.',
    'nerd|Per the house rule, that is correct.',
    'green|Wait, I get money for that? Best rule ever.',
  ]),
  heroWon: parse([
    'Nice hand.', 'Look who woke up.', 'Somebody brought their A game.', 'Well, well.', "Don't get cocky.", 'Lucky.',
    'Okay, I see you.', "Enjoy it while it lasts.", 'That was a big one for you.', 'Didn’t think you had it.', 'Respect.',
    'You been practicing?', 'Who taught you that?', 'Fine, you can stay.', 'Big stack energy.',
    'loud|Somebody finally showed up to play!', 'loud|Oh, now it’s a game!',
    'terse|Nice.', 'terse|Hm.', 'terse|Wow.',
    'grump|Of course.', 'grump|Sure. Why not you.',
    'nerd|Well played. I would have done the same.', 'nerd|That bet size was a little thin, but it worked.',
    'green|How did you know?',
    'Alright, alright.', 'Hot hand over here.', 'Look out.', 'Somebody’s been practicing on their phone.', 'Okay, who taught you that?', 'Enjoy it. I’m coming for it.', 'Good. Now give it back.', 'Watch out, we’ve got a player.', 'terse|Good hand.', 'loud|Somebody stop this person!',
  ]),
  allInReact: parse([
    'Whoa.', 'Here we go.', 'Big moment.', 'Oh boy.', 'Somebody means business.', 'Popcorn time.', "Now it's a party.",
    'All the chips. All of them.', 'This is why I come every week.', 'Get the cameras.', 'Sweat it out.', 'That escalated.',
    'Gutsy.', 'Somebody is not bluffing. Or is.', 'Pressure.', 'Nobody breathe.', 'Brave or crazy?', 'Ooh, spicy.',
    'loud|ALL IN! Let’s gooo!', 'loud|Everybody up! This is a big one!', 'loud|Call! Call! Call!',
    'terse|Wow.', 'terse|Hm.', 'terse|Big.',
    'grump|Here we go again.',
    'nerd|Stack-to-pot ratio says that was coming.', 'nerd|Interesting shove size.',
    'green|Wait, what does all-in mean again? Oh. Oh no.',
    'Oh, it’s happening.', 'Somebody hold my drink.', 'Big swing.', 'Here comes the sweat.', 'This one decides the night.', 'Nobody touch the table.', 'Deal it slow.', 'Run it, dealer.', 'terse|Oof.', 'loud|THIS IS IT!',
  ]),
  heroPeek: parse([
    'Forget what you had?', 'Still there?', "They didn't change.", 'Checking again, huh?', 'Saw that.', 'Looked twice. Noted.',
    'Something you want to tell us?', "Don't worry, they're still yours.", 'That card scare you?', 'Interesting time to look.',
    'loud|Somebody is double-checking!', 'loud|Ooh, look who peeked!',
    'terse|Hm.', 'terse|Noted.',
    'grump|Just play the hand.', 'grump|Every time.',
    'nerd|You know that’s a tell, right?', 'nerd|Classic re-check after the scare card.',
    'green|I do that too. I never remember mine.',
  ]),
  playBlind: parse([
    "I'm not even looking this hand.", 'Playing these blind. Watch.', "Don't need to look.", 'Blind. Let’s go.', "Cards? Who needs 'em.",
    "I'm not looking. Somebody stop me.", 'Going in blind.',
    'loud|BLIND! I am playing this one BLIND!', 'loud|No look! Nobody tell me what I have!',
    'terse|Not looking.', 'terse|Blind.',
    'grump|Might as well. Looking hasn’t helped.',
    'nerd|Technically any two cards have equity.',
    'green|Is that allowed? I’m doing it.',
  ]),
  blindWin: parse([
    "Didn't even look!", 'Never looked. Never needed to.', 'Blind and still got it.', "Let's see what I had... oh, nice.", 'Eyes closed, chips in.',
    'loud|DIDN’T EVEN LOOK! Somebody write this down!', 'terse|Didn’t look.', 'grump|Figures. The one time I don’t look.',
    'nerd|Variance is a beautiful thing.', 'green|Wait, I won? What did I have?',
  ]),
  callOutLook: parse([
    'You looked. I saw you.', "Nice try. You looked at the deal.", 'I watched you look.', "You've looked. Twice.", 'Sure you haven’t.',
    "Come on, I saw the corners come up.", 'Saw that.', "You're a bad liar.",
    'loud|LIAR! You totally looked!', 'terse|You looked.', 'grump|Don’t insult me.', 'nerd|Your cards were up a full second.',
  ]),
  noLookReact: parse([
    'Ballsy.', 'Not even looking? Okay.', 'Somebody’s feeling it.', 'That’s just reckless.', 'Respect.', 'You’re crazy.', 'Who does that?',
    'Unreal.', 'Didn’t even look. Come on.',
    'loud|Oh, it’s ON now!', 'terse|Hm.', 'grump|Show-off.', 'nerd|Any two cards. Bold.', 'green|Wait, you can do that?',
  ]),
  chatReply: parse([
    'Ha.', 'Says you.', 'Every week with this.', 'True.', 'Can confirm.', 'Big if true.', 'No comment.', 'Facts.', 'Okay, sure.',
    "Here we go.", 'Don’t get started.', 'Not this again.', 'Same.', 'Agreed.', 'Ha. Good one.', 'You said that last week.',
    'I was gonna say that.', 'Speak for yourself.', 'Somebody had to say it.', 'You wish.', 'Bold claim.', "I'm writing that down.",
    'Tell me about it.', 'Wild.', 'Classic.', 'Is that a threat?', 'Deal, dealer.', 'Focus, people.', "Don't jinx it.",
    'loud|HA! Absolutely!', 'loud|Preach!', 'loud|Somebody put that on a T-shirt!',
    'terse|Ha.', 'terse|Yep.', 'terse|Sure.', 'terse|Mm.',
    'grump|Can we just play?', 'grump|Nobody asked.',
    'nerd|Technically, yes.', 'nerd|Source?',
    'green|Wait, what?',
    'You’re not wrong.', 'That tracks.', 'Can’t argue with that.', 'Oh, absolutely not.', 'Respectfully, no.', 'Hard agree.', 'Hard disagree.', 'This again?', 'Sure, Jan.', 'We’ll see.', 'I’ll allow it.', 'Strong words.', 'You’re cut off.', 'Somebody write that down.', 'I like where your head’s at.', 'terse|Heh.', 'terse|True.', 'loud|HA! Facts!',
  ]),
  idle: parse([
    // The garage
    'Whose deal is it?', 'Anybody need a drink?', "I'm just here for the snacks.", 'Shuffle up.', 'What time is it?',
    'Is the garage fridge still making that noise?', 'Who left the door up? The mosquitoes are getting in.', 'Somebody crack a window. Or the door.',
    'Is that the space heater or my bad luck?', "Don't lean on the workbench, it's holding the whole garage up.", 'Who parked the minivan this close?',
    'This garage has seen some things.', 'Good chips tonight. Somebody bought the clay ones.', 'Is that a new felt? Fancy.',
    'Pass the pretzels.', 'Who brought the pimento cheese?', 'Who finished the queso?', "There's more ice in the cooler.",
    'Somebody get the box fan going.', "It's a sauna in here. It's always a sauna in here.", 'The garage door opener just made a noise. Ignore it.',
    'Careful, the cup holder on that side is broken.', 'If the lights flicker, that’s normal.',
    // Neighborhood, Cary, the Triangle
    'Did you see the HOA email about the trash cans?', 'Somebody on Nextdoor is mad about leaf blowers again.', "Pollen's so bad my truck is yellow.",
    'Traffic on 40 was a parking lot.', 'Took me twenty minutes to get through the Walnut Street light.', 'The 540 tolls are going to bankrupt me.',
    'Anybody been to the new brewery downtown?', 'Wegmans on a Saturday is a contact sport.', 'Harris Teeter had a sale on ribeyes, just saying.',
    'Costco was out of the good rotisserie chicken.', 'Cook Out run after this?', 'Bojangles for breakfast tomorrow, who’s in?',
    'My kid has travel soccer at seven a.m. tomorrow. I hate myself.', 'Lazy Daze is coming up, the whole family wants to go.', 'Anybody hiking Umstead this weekend?',
    'Saw a deer on the greenway again.', 'My lawn has more clover than grass at this point.', 'Pine straw or mulch? Settle it tonight.',
    'Somebody in the cul-de-sac got a pickleball court. It’s over for all of us.', 'They’re building another apartment complex off Kildaire.',
    'Duke or Carolina? Careful how you answer.', 'Wolfpack fans, sound off.', 'Canes looked good this week.', 'Bulls game next weekend?',
    "It's going to be ninety degrees and humid tomorrow. In December. Probably.", 'Is it hurricane season or just Tuesday?', 'Sweet tea or unsweet? Wrong answers only.',
    'Who’s grilling this weekend?', 'My smoker has been going since six a.m.', 'Brisket was perfect. Bark like a tree.',
    'My neighbor’s Christmas lights are already up. In November.', 'The school pickup line is a war zone.', 'Is RTP even a place, or just a vibe?',
    // Poker
    'Big pot coming, I can feel it.', 'Card dead all night.', 'Somebody shuffle better.', 'I need a hand. Any hand.', 'One of these is going to be my hand.',
    'Remember when I won that huge pot? Neither do I.', 'I could fold every hand and still be in the lead for snacks eaten.', 'New deck, new me.',
    'These cards hate me.', 'Hit me, dealer. Wrong game. Whatever.', 'Waiting on a real hand here.', 'I am a patient person. Mostly.',
    'Nobody tell me the odds.', 'Is the rake the snacks?', 'Blinds are going up? No? Good.',
    // Loud
    'loud|Who’s ready to gamble?', 'loud|Somebody make it interesting!', 'loud|Big hands only tonight!', 'loud|Turn up the music!',
    'loud|Is this a poker game or a library?', 'loud|Somebody raise! I’m begging you!', 'loud|We should do this every night!', 'loud|Garage poker is the best poker!',
    'loud|Hey, who’s ready to lose some chips? Not me. You.', 'loud|I love this game!', 'loud|Let’s play some cards!',
    // Quiet
    'terse|Deal.', 'terse|Next.', 'terse|Hm.', 'terse|Cards.', 'terse|Go.', 'terse|Yep.', 'terse|Okay.',
    // Grumpy
    'grump|Can we speed this up?', 'grump|Who keeps touching the chips?', 'grump|Every week, same thing.', 'grump|Whatever.',
    'grump|Somebody turn off that music.', 'grump|My back hurts from this chair.', 'grump|Just deal the cards.', "grump|Don't talk to me about the HOA.",
    // Numbers
    'nerd|The odds of flopping a set are about one in eight.', 'nerd|Pot odds are your friend, people.', 'nerd|That shuffle was not random. Just saying.',
    'nerd|I tracked my results. Do not ask.', 'nerd|Statistically, somebody is due.', 'nerd|Did you know there are 1,326 starting hands?',
    // New
    'green|Is a flush the same suit or the numbers in a row?', 'green|Wait, what beats what again?', 'green|Do aces count high or low?', 'green|What’s a limp?',
    'green|Can I see the cheat sheet again?', 'green|Is three of a kind good?', 'green|Remind me, what’s the big blind?',
    'green|Is it bad that I like every hand?', 'green|How do you all shuffle like that?', 'green|Do I have to bet, or can I just watch?',
    'green|What does it mean when everybody checks?', 'green|Is a straight five in a row, or four?',
    // More garage
    'Who has the garage door remote? It keeps going up.', 'Is that a new beer fridge? Look at you.', 'Somebody bring the folding chairs back this time.',
    'The pegboard is the most organized thing in this house.', 'Who labeled every drawer in this tool chest? Respect.', 'Is that the same extension cord from last year?',
    'The shop light is buzzing again.', 'There’s a wasp nest in the corner. Nobody panic.', 'I can hear the dryer running inside. Livin’ large.',
    'Is that a Shop-Vac or a jet engine?', 'Somebody step on the stink bug, please.', 'Every garage needs a dartboard. This one has two.',
    'This cooler has been in four moves and two divorces. Not mine.', 'Do not touch the thermostat on the space heater.', 'Who keeps bringing the off-brand ranch?',
    'The good bottle opener is magnetic. It’s on the fridge.', 'This garage smells like cut grass and poker.', 'Somebody get the bug zapper going.',
    'Paper plates in the cabinet above the workbench.', 'Whose kid left a scooter behind my car?', 'The recycling bin is full of seltzer cans. Classic.',
    'I swear the garage door just opened on its own.', 'New felt smells better than the old felt.', 'Who parked behind me? I’m not leaving anyway.',
    // More neighborhood
    'The lake by the greenway is gross this time of year.', 'My neighbor power-washed their driveway at seven a.m. On a Saturday.', 'The HOA said my mailbox is the wrong shade of black.',
    'Leaf pickup is next week. Get those piles to the curb.', 'Who’s doing the neighborhood 5K? Not me.', 'The new Publix is nice, but it’s no Harris Teeter.',
    'There’s a food truck rodeo downtown next weekend.', 'Did you see the house on the corner went for way over asking?', 'They’re widening the road again. Forever construction.',
    'The cicadas are back. Or they never left.', 'Somebody’s dog barks every time a car drives by. Every car.', 'Kids’ fall ball starts next week. Pray for me.',
    'The school car line moves slower than this hand.', 'Got stuck behind a tractor on the way here. In Cary.', 'My sprinkler system has a mind of its own.',
    'I spent all day putting down pine straw. My back is done.', 'The town plays movies in the park this summer.', 'Our street has three Teslas and one lawn gnome.',
    'Somebody on Nextdoor lost a cat named Biscuit again.', 'The neighbors’ inflatable snowman deflates every night at ten.', 'Going to the beach this weekend? Traffic on 40 east, good luck.',
    'Mountains or beach? Three hours either way.', 'The Fair is coming. Deep-fried everything.', 'Who still has a landline? Anybody?',
    // More poker
    'One time, dealer. One time.', 'I’ll know it’s my night when I win a hand.', 'Cards have been cold since the Carter administration.', 'I’m saving my good hands for later.',
    'Feels like a flush kind of night.', 'Somebody is going to pay me off tonight. I can feel it.', 'My lucky chip is in my other pants.',
    'I have a system. The system is hope.', 'I fold so much I should get a frequent folder card.', 'Every hand is a learning experience. Expensive learning.',
    'I’d like to see a flop at some point this year.', 'Who keeps getting all the aces? Show yourself.', 'I came here to have fun and win money. Fifty percent so far.',
    'Remember: it’s only gambling if you lose.', 'Chips are just tiny clay coasters with feelings.', 'At this point I’m playing for the snacks.',
    'loud|Somebody shuffle up and deal, let’s GO!', 'loud|Whoever wins the next pot buys the Cook Out!', 'loud|We’re making memories tonight!', 'loud|Big hands, big hearts, big pots!',
    'loud|Nobody’s going home early tonight!', 'loud|This is the best garage on the street, and I will fight anyone who disagrees!',
    'terse|Shuffle.', 'terse|Mm-hm.', 'terse|Next one.', 'terse|Ok, go.', 'terse|Sure.',
    'grump|My chair is wobbling. Again.', 'grump|Who picked this music?', 'grump|Every hand takes forever.', 'grump|I should have stayed home.',
    'nerd|You’ll get pocket aces once every 221 hands. I’m at 300.', 'nerd|Statistically I’m due. Statistics don’t care.', 'nerd|There are 2,598,960 five-card hands. I’ve seen maybe four good ones.',
  ]),
};

/** Comments on the board from players who aren't in the hand, by what the board looks like. */
export const BOARD: Record<'monotone' | 'paired' | 'ace' | 'low' | 'broadway' | 'any', string[]> = {
  monotone: ['All one suit. Somebody has a flush.', 'Three of a suit. Somebody just got a draw.', 'Whoa, flush city.', 'One suit on the board. Spooky.', 'Somebody’s holding the ace of that suit, I guarantee it.'],
  paired: ['Paired board. Trips out there?', 'Board paired. Careful now.', 'That pairs the board. Full house anyone?', 'Board paired. Here come the boats.'],
  ace: ['Ace on the board. Everybody has an ace now.', 'There’s the ace. Of course.', 'Ace hits. Somebody just got happy.', 'Ace. Somebody just sat up straight.'],
  low: ['Baby cards.', 'Rag city.', 'Nobody has that board.', 'That board is all limpers.', 'Low and dry.'],
  broadway: ['Big cards everywhere.', 'Lot of paint on that board.', 'Broadway board. Somebody has it.', 'Face cards for days.'],
  any: ['Interesting.', 'Ooh.', 'Hmm, that changes things.', 'Good card for somebody.', 'Scary card.', 'Blank.', 'That’s a brick.', 'Okay, dealer.', 'Hit somebody.', 'Missed everybody. Probably.'],
};

/** What low-skill players blurt out when they bet, which gives their hand away. */
export const LEAK_LINES: Record<'nuts' | 'strong' | 'medium' | 'air' | 'weakDraw' | 'strongDraw' | 'weakMade', string[]> = {
  nuts: ["I'm gonna need you to call this.", 'You sure you want to stick around?', 'Go ahead. Call.', 'I would really love a call here.', 'Please call. Please.', 'This is a good bet. Trust me.', "Don't fold. I mean, do what you want."],
  strong: ['I like my hand.', 'Bet. A real bet.', "Let's make it interesting.", 'Feeling good about this one.', "I'll bet. Confidently.", 'You might want to fold. Or not.'],
  medium: ['Eh. Bet, I guess.', 'Small bet. Just to see.', 'This is a little bet.', 'I bet. Kind of.'],
  weakMade: ['I have something. Small something.', 'Bet. Mild bet.', 'Bet, but nicely.'],
  strongDraw: ['Bet! Big things coming.', 'I need one card. I mean, bet.', 'Building the pot. For reasons.'],
  weakDraw: ['Uh… bet.', 'Bet. Hoping.', 'A little bet. A prayer.'],
  air: ['Uh… bet.', "I'll just put this out here.", 'Bet. Probably.', 'Totally have it. Bet.', 'Big bet. Very big. Very real.', 'I definitely have a hand. Bet.'],
};

/**
 * What players say when something has happened more than once tonight. {n} "three", {N} "Three",
 * {times} "twice" / "three times", {Times} capitalized.
 */
export type MemoryKind = 'wonAgain' | 'lostAgain' | 'youAgain' | 'ownYou';
export const MEMORY: Record<MemoryKind, StockLine[]> = {
  wonAgain: parse([
    "That's {n} pots for me tonight.", '{N} tonight. Who’s counting? Me.', 'Number {n}. Keep them coming.', "I'm on a heater. That's {n}.",
    'Somebody keep track. That’s {n}.', '{N} pots. This is my garage now.', 'Am I the main character tonight? That’s {n}.',
    'loud|That’s {n} tonight! Somebody stop me!', 'loud|{N}! {N} pots! Write it on the whiteboard!',
    'terse|{N}.', 'terse|{N} tonight.',
    'grump|{N} pots tonight and I’m still down.', 'nerd|{N} pots won. Running above expectation.', 'green|Is {n} a lot? It feels like a lot.',
  ]),
  lostAgain: parse([
    "That's {times} tonight.", '{Times} now. {Times}.', 'Same thing as before. Unreal.', 'This is becoming a pattern.', 'Déjà vu. Expensive déjà vu.',
    'I lose a big one every time I sit in this chair. {Times} now.',
    'loud|{Times} tonight! Are you kidding me?', 'terse|Again.', 'terse|{Times}.',
    'grump|{Times} tonight. {Times}!', 'grump|Of course. {Times}.', 'nerd|{Times} tonight. That’s a trend, not variance.', 'green|Is this normal? {Times} now?',
  ]),
  youAgain: parse([
    'You again?', "That's {times} you've gotten me tonight.", "Okay, that's {n} off me. I'm watching you.", "I'm going to remember that. {Times} now.",
    'Why is it always you?', 'You have my number tonight.', 'Stop picking on me. {Times}!', 'Fine. {Times}. Next one is mine.',
    'loud|{Times} tonight! Get out of my head!', 'terse|You again.', 'terse|{Times}.',
    'grump|{Times}. You. Again.', 'grump|Of course it’s you.', 'nerd|{Times} against you tonight. Adjusting.', 'green|How do you keep doing that?',
  ]),
  ownYou: parse([
    "That's {times} tonight, friend.", "I've got your number tonight.", 'Keep sending them my way.', 'Same result as last time.',
    'You keep walking into it. {Times} now.', 'We should do this every week. Oh wait.', 'Thanks again. {Times}!',
    'loud|{Times}! You’re my favorite customer!', 'terse|{Times}.', 'terse|Again. Thanks.',
    'grump|At least I win against somebody.', 'nerd|{Times} now. You keep calling in the same spot.', 'green|I beat you again? I think I’m getting good!',
  ]),
};
