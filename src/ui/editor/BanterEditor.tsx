import { useState } from 'react';
import type { BanterEvent, BanterLine, Profile, StateDef } from '../../profiles/types';
import { Section, removeBtn } from './fields';
import { LockToggle } from '../SharingGuide';
import type { Pronouns } from '../../profiles/pronouns';

const EVENTS: [BanterEvent, string][] = [
  ['wonPot', 'Wins a pot'],
  ['lostBigPot', 'Loses a big pot'],
  ['foldedToRaise', 'Folds to a bet'],
  ['sevenDeuceWin', 'Wins with 7-2'],
  ['otherSevenDeuce', "Pays someone's 7-2"],
  ['collectBounty', 'You pay their 7-2 and groan'],
  ['stateEnter', 'Mood changes'],
  ['needleHero', 'Needles you'],
  ['beingBluffed', 'Catches your bluff'],
  ['betting', 'While betting'],
  ['reactNeedle', 'You needle them'],
  ['reactCompliment', 'You compliment them'],
  ['otherWon', 'Someone else wins'],
  ['heroWon', 'You win a big pot'],
  ['allInReact', 'Someone goes all-in'],
  ['boardReact', 'Comments on the board'],
  ['chatReply', 'Answers table chatter'],
  ['entrance', 'Sits down for the night'],
  ['reactGroan', 'You groan'],
  ['reactBrag', 'You brag about 7-2'],
  ['correctTerm', 'Corrects your rules talk'],
  ['idle', 'Idle chatter'],
  ['heroPeek', 'Catches you re-checking your cards'],
  ['playBlind', 'Plays a hand without looking'],
  ['blindWin', 'Wins without looking'],
  ['callOutLook', 'Catches your "haven\'t looked" lie'],
  ['noLookReact', 'Reacts to someone not looking'],
];

export function BanterEditor({ banter, states, set, P }: { banter: Profile['banter']; states: StateDef[]; set: (b: Profile['banter']) => void; P: Pronouns }) {
  const [event, setEvent] = useState<BanterEvent>('wonPot');
  const [text, setText] = useState('');
  const [stateTag, setStateTag] = useState('');
  const lines = banter[event] ?? [];
  const setLines = (ls: BanterLine[]) => set({ ...banter, [event]: ls });
  return (
    <Section title="BANTER">
      <label className="block">
        <span className="text-xs text-muted">When {P.he}…</span>
        <select value={event} onChange={(e) => setEvent(e.target.value as BanterEvent)} className="mt-1 h-11 w-full rounded-xl border border-line bg-raised px-2">
          {EVENTS.map(([id, name]) => <option key={id} value={id}>{name} ({(banter[id] ?? []).length})</option>)}
        </select>
      </label>
      {event === 'correctTerm' && <p className="mt-2 text-xs text-muted">Anyone with lines here becomes a rules guy. Mention the term being corrected (check-raise, committed, flop/turn, string, raise) so the right line answers the right misuse.</p>}
      {event === 'betting' && <p className="mt-2 text-xs text-muted">Low-skill players blurt these out; skilled players stay quiet.</p>}
      <ul className="mt-3 flex flex-col gap-2">
        {lines.map((l, k) => (
          <li key={k} className="flex items-start justify-between gap-2 rounded-lg bg-raised px-3 py-2 text-sm">
            <span className="min-w-0 flex-1">
              "{l.text}"
              {l.state && <span className="ml-1 text-xs text-gold">only when {states.find((s) => s.id === l.state)?.name ?? l.state}</span>}
              {l.private && <span className="ml-1 text-xs text-gold">private</span>}
            </span>
            <LockToggle what={`"${l.text}"`} on={!!l.private} set={(v) => setLines(lines.map((x, j) => (j === k ? { ...x, private: v || undefined } : x)))} />
            <button className={removeBtn} onClick={() => setLines(lines.filter((_, j) => j !== k))}>Remove</button>
          </li>
        ))}
        {lines.length === 0 && <li className="text-sm text-muted">No lines yet; stock lines get used.</li>}
      </ul>
      <div className="mt-3 flex flex-col gap-2">
        <input
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder={`Something ${P.hed} say`}
          className="h-11 w-full rounded-xl border border-line bg-raised px-3 outline-none focus:border-gold"
        />
        {states.length > 1 && (
          <select value={stateTag} onChange={(e) => setStateTag(e.target.value)} className="h-10 rounded-lg border border-line bg-surface px-2 text-sm">
            <option value="">Any mood</option>
            {states.map((s) => <option key={s.id} value={s.id}>Only when {s.name}</option>)}
          </select>
        )}
        <button
          disabled={!text.trim()}
          onClick={() => { setLines([...lines, { text: text.trim(), ...(stateTag ? { state: stateTag } : {}) }]); setText(''); }}
          className="h-11 rounded-xl bg-gold font-display font-semibold text-on-gold disabled:opacity-40"
        >
          Add line
        </button>
      </div>
    </Section>
  );
}
