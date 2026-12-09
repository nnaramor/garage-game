import { useState } from 'react';
import { useApp } from '../store/app';
import { TABLE_STYLES } from '../bots/style';
import { HABITS, QUESTIONS, SAYINGS, ask, profileFromAnswers, type PlayerAnswers } from '../profiles/describe';
import { saveProfile } from '../profiles/edit';
import { privateParts } from '../profiles/share';
import { ARCHETYPE_LABELS, type Profile } from '../profiles/types';
import type { Gender } from '../profiles/pronouns';
import type { SessionRules } from '../engine/session';
import { Btn, Screen } from './bits';
import { Chips } from './editor/fields';
import { GameFields, cashRules } from './GameFields';
import { SharingGuide } from './SharingGuide';

type Step = { kind: 'game' } | { kind: 'names' } | { kind: 'player'; i: number } | { kind: 'review' } | { kind: 'done'; made: Profile[] };

const NOT_SURE = 'x';
const blank = (name: string, gender: Gender): PlayerAnswers => ({ name, gender, answers: {}, habits: [], sayings: {} });
const inputCls = 'h-11 w-full rounded-xl border border-line bg-raised px-3 outline-none focus:border-gold';

/** "Tell me about your group": the game, who's in it, a page of plain questions per player, then a check before saving. */
export function DescribeGroup() {
  const { settings, setSettings, go, reloadProfiles } = useApp();
  const [step, setStepRaw] = useState<Step>({ kind: 'game' });
  const setStep = (s: Step) => { setStepRaw(s); window.scrollTo(0, 0); };
  const [groupName, setGroupName] = useState(settings.groupName ?? '');
  const [rules, setRules] = useState<SessionRules>(() => cashRules(settings.rules));
  const [style, setStyle] = useState(settings.tableStyle);
  const [players, setPlayers] = useState<PlayerAnswers[]>([]);
  const [me, setMe] = useState<number | null>(null);
  const [newName, setNewName] = useState('');

  const leave = () => {
    if (players.length && step.kind !== 'done' && !window.confirm('Leave without saving? Your answers so far will be lost.')) return;
    go('players');
  };
  const update = (i: number, patch: Partial<PlayerAnswers>) => setPlayers(players.map((p, j) => (j === i ? { ...p, ...patch } : p)));

  if (step.kind === 'game') {
    return (
      <Screen title="Tell me about your group" kicker="YOUR GROUP · 1 OF 3" back={leave}>
        <p className="-mt-2 text-sm leading-5 text-muted">
          A few plain questions about the game and each player, about a minute a player. You get a bot for each one that plays like them.
          Nothing leaves this phone unless you share it, and you can fine-tune anything later.
        </p>
        <label className="block">
          <span className="text-xs text-muted">What do you call the game?</span>
          <input value={groupName} onChange={(e) => setGroupName(e.target.value)} placeholder="e.g. Thursday garage game" className={`mt-1 ${inputCls}`} />
        </label>
        <GameFields rules={rules} setRules={setRules} title="WHAT YOU PLAY" />
        <fieldset className="flex flex-col gap-2">
          <legend className="mb-2 font-display text-xs tracking-[.1em] text-gold">WHAT KIND OF TABLE</legend>
          {Object.values(TABLE_STYLES).map((st) => (
            <button key={st.id} onClick={() => setStyle(st.id)} aria-pressed={style === st.id}
              className={`flex min-h-12 flex-col items-start justify-center rounded-xl border px-3 py-2 text-left ${style === st.id ? 'border-gold bg-gold-tint' : 'border-line bg-raised'}`}>
              <span className="font-semibold">{st.name}</span>
              <span className="text-xs text-muted">{st.description}</span>
            </button>
          ))}
        </fieldset>
        <Btn kind="primary" className="sticky bottom-[max(12px,env(safe-area-inset-bottom))] h-14 text-lg shadow-lg" onClick={() => setStep({ kind: 'names' })}>Next: who plays</Btn>
      </Screen>
    );
  }

  if (step.kind === 'names') {
    const add = () => {
      const n = newName.trim();
      if (!n) return;
      setPlayers([...players, blank(n, 'm')]);
      setNewName('');
    };
    return (
      <Screen title="Who plays?" kicker="YOUR GROUP · 2 OF 3" back={() => setStep({ kind: 'game' })}>
        <p className="-mt-2 text-sm leading-5 text-muted">Add the regulars, yourself included if you'll share this with them. Mark which one is you: you'll never play against your own bot.</p>
        <div className="flex gap-2">
          <input value={newName} onChange={(e) => setNewName(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') add(); }} placeholder="Name" aria-label="Player name" className={inputCls} />
          <button onClick={add} disabled={!newName.trim()} className="h-11 shrink-0 rounded-xl bg-gold px-4 font-display font-semibold text-on-gold disabled:opacity-40">Add</button>
        </div>
        <ul className="flex flex-col gap-2">
          {players.map((p, i) => (
            <li key={i} className="flex flex-col gap-2 rounded-xl border border-line bg-raised p-3">
              <div className="flex items-center justify-between gap-2">
                <span className="min-w-0 truncate font-semibold">{p.name}</span>
                <button onClick={() => { setPlayers(players.filter((_, j) => j !== i)); setMe(me === i ? null : me !== null && me > i ? me - 1 : me); }} className="h-9 shrink-0 rounded-full border border-loss-line px-3 text-xs text-loss">Remove</button>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <Chips options={[['m', 'He'], ['f', 'She']] as [Gender, string][]} value={p.gender} set={(g) => update(i, { gender: g })} label={`Pronouns for ${p.name}`} />
                <label className="ml-auto flex min-h-9 items-center gap-2 text-sm">
                  <input type="checkbox" checked={me === i} onChange={(e) => setMe(e.target.checked ? i : null)} className="h-5 w-5 accent-gold" />
                  This is me
                </label>
              </div>
            </li>
          ))}
        </ul>
        {players.length === 0 && <p className="text-sm text-muted">No one yet.</p>}
        <Btn kind="primary" className="sticky bottom-[max(12px,env(safe-area-inset-bottom))] h-14 text-lg shadow-lg" disabled={!players.length} onClick={() => setStep({ kind: 'player', i: 0 })}>
          Next: about each player
        </Btn>
      </Screen>
    );
  }

  if (step.kind === 'player') {
    const i = step.i;
    const p = players[i];
    const last = i === players.length - 1;
    const q = (t: string) => ask(t, p.name, p.gender);
    return (
      <Screen title={p.name} kicker={`YOUR GROUP · 3 OF 3 · PLAYER ${i + 1} OF ${players.length}`} back={() => setStep(i === 0 ? { kind: 'names' } : { kind: 'player', i: i - 1 })}>
        {me === i && <p className="-mt-2 rounded-xl border border-gold-line bg-gold-tint p-3 text-sm leading-5">This is you. Answer the way the others see you: it's the bot they'll play against when you share the group.</p>}
        <label className="block">
          <span className="text-xs text-muted">In a few words (optional)</span>
          <input value={p.label ?? ''} onChange={(e) => update(i, { label: e.target.value })} placeholder="e.g. Few hands, played big" className={`mt-1 ${inputCls}`} />
        </label>
        {QUESTIONS.map((qq) => {
          const v = p.answers[qq.id];
          return (
            <div key={qq.id} className="rounded-xl border border-line bg-surface p-3">
              <p className="mb-2 text-[15px] font-semibold leading-5">{q(qq.text)}</p>
              <Chips
                label={q(qq.text)}
                options={[...qq.choices.map((c) => [String(c.value), q(c.label)] as [string, string]), [NOT_SURE, 'Not sure']]}
                value={typeof v === 'number' ? String(v) : v === null ? NOT_SURE : ''}
                set={(s) => update(i, { answers: { ...p.answers, [qq.id]: s === NOT_SURE ? null : Number(s) } })}
              />
            </div>
          );
        })}
        <div className="rounded-xl border border-line bg-surface p-3">
          <p className="text-[15px] font-semibold leading-5">Any habits you've spotted?</p>
          <p className="mt-1 text-xs leading-5 text-muted">These start private (locked): a habit like this is usually your edge, and stays on your phone if you share the group.</p>
          <div className="mt-2 flex flex-col">
            {HABITS.map((h) => (
              <label key={h.id} className="flex min-h-11 items-center justify-between gap-3 text-sm">
                <span>{h.label}</span>
                <input type="checkbox" checked={p.habits.includes(h.id)} onChange={(e) => update(i, { habits: e.target.checked ? [...p.habits, h.id] : p.habits.filter((x) => x !== h.id) })} className="h-6 w-6 shrink-0 accent-gold" />
              </label>
            ))}
          </div>
        </div>
        <div className="rounded-xl border border-line bg-surface p-3">
          <p className="text-[15px] font-semibold leading-5">Things {q('{he}')} says (optional)</p>
          <p className="mt-1 text-xs leading-5 text-muted">{q('{his}').replace(/^./, (c) => c.toUpperCase())} real lines make the bot sound like {q('{name}')}. Leave blank for stock lines.</p>
          <div className="mt-2 flex flex-col gap-2">
            {SAYINGS.map((s) => (
              <label key={s.event} className="block">
                <span className="text-xs text-muted">{q(s.prompt)}</span>
                <input value={p.sayings[s.event] ?? ''} onChange={(e) => update(i, { sayings: { ...p.sayings, [s.event]: e.target.value } })} className={`mt-1 ${inputCls}`} />
              </label>
            ))}
          </div>
        </div>
        <Btn kind="primary" className="sticky bottom-[max(12px,env(safe-area-inset-bottom))] h-14 text-lg shadow-lg" onClick={() => setStep(last ? { kind: 'review' } : { kind: 'player', i: i + 1 })}>
          {last ? 'Next: check and save' : `Next: ${players[i + 1].name}`}
        </Btn>
      </Screen>
    );
  }

  if (step.kind === 'review') {
    const made = players.map((p) => profileFromAnswers(p));
    const save = async () => {
      for (const p of made) await saveProfile(p, 'Created from questions');
      await setSettings({
        rules, tableStyle: style,
        ...(groupName.trim() ? { groupName: groupName.trim() } : {}),
        ...(me !== null ? { selfId: made[me].id } : {}),
      });
      await reloadProfiles();
      setStep({ kind: 'done', made });
    };
    return (
      <Screen title="Check and save" kicker="YOUR GROUP" back={() => setStep({ kind: 'player', i: players.length - 1 })}>
        <ul className="flex flex-col gap-2">
          {made.map((p, i) => {
            const kept = privateParts(p);
            const unsure = Object.values(p.sliders).filter((s) => s.confidence === 'low').length;
            return (
              <li key={i}>
                <button onClick={() => setStep({ kind: 'player', i })} className="flex min-h-14 w-full items-center gap-3 rounded-xl border border-line bg-raised px-3 py-2 text-left">
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full border-2 border-line-strong bg-avatar font-display text-sm font-semibold">{p.initials}</span>
                  <span className="min-w-0 flex-1">
                    <span className="block font-semibold">{p.name}{me === i ? ' (you)' : ''}</span>
                    <span className="block text-xs text-muted">
                      {ARCHETYPE_LABELS[p.archetype]}{p.label ? ` · ${p.label}` : ''}
                      {p.states.length ? ' · tilts' : ''}
                      {unsure ? ` · ${unsure} "not sure"` : ''}
                      {kept.length ? ` · private: ${kept.join(', ')}` : ''}
                    </span>
                  </span>
                  <span className="text-xs text-gold">Change</span>
                </button>
              </li>
            );
          })}
        </ul>
        <p className="text-xs leading-5 text-muted">"Not sure" answers start in the middle, and the bot drifts further from them each session. Fix them later in Players once you've watched a few hands.</p>
        <Btn kind="primary" className="sticky bottom-[max(12px,env(safe-area-inset-bottom))] h-14 text-lg shadow-lg" onClick={() => void save()}>Save {made.length} player{made.length === 1 ? '' : 's'}</Btn>
      </Screen>
    );
  }

  return (
    <Screen title="Your group is set up" kicker="YOUR GROUP" back={() => go('home')}>
      <p className="-mt-2 text-sm leading-5 text-muted">
        {step.made.length} player{step.made.length === 1 ? '' : 's'} saved. Play against them now, fine-tune anyone in Players, or send the group to the people in it.
      </p>
      <SharingGuide />
      <Btn kind="primary" className="h-14 text-lg" onClick={() => go('roster')}>Start a session</Btn>
      <Btn onClick={() => go('data')}>Share with the group</Btn>
      <Btn onClick={() => go('players')}>Fine-tune players</Btn>
    </Screen>
  );
}
