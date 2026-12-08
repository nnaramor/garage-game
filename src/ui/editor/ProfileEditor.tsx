import { useEffect, useState } from 'react';
import { useApp } from '../../store/app';
import { db } from '../../db/db';
import { blankProfile, saveProfile } from '../../profiles/edit';
import { initialsOf, sliderValues } from '../../profiles/build';
import { memoryOf } from '../../bots/peek';
import { straddleKeen } from '../../bots/policy';
import { ARCHETYPE_LABELS, SLIDER_HELP, SLIDER_KEYS, SLIDER_LABELS, type Archetype, type Confidence, type Profile } from '../../profiles/types';
import { Btn, Screen } from '../bits';
import { Chips, Section, Step, TextField, Toggle } from './fields';
import { QuirkEditor } from './QuirkEditor';
import { StateEditor } from './StateEditor';
import { BanterEditor } from './BanterEditor';
import { pro, type Gender } from '../../profiles/pronouns';
import { LockToggle, SharingGuide } from '../SharingGuide';

const ARCHETYPES = (Object.keys(ARCHETYPE_LABELS) as Archetype[]).map((a) => [a, ARCHETYPE_LABELS[a]] as [Archetype, string]);
const CONF: [Confidence, string][] = [['low', 'Low'], ['med', 'Med'], ['high', 'High']];

/** Edit a character sheet. Nothing is saved until you tap Save. */
export function ProfileEditor() {
  const { editingId, go, reloadProfiles } = useApp();
  const [p, setP] = useState<Profile | null>(null);
  const [isNew, setIsNew] = useState(false);

  useEffect(() => {
    void (async () => {
      const existing = editingId ? await db.profiles.get(editingId) : undefined;
      setIsNew(!existing);
      setP(existing ? structuredClone(existing) : blankProfile('New player'));
    })();
  }, [editingId]);

  if (!p) return null;
  const up = (patch: Partial<Profile>) => setP({ ...p, ...patch });
  const P = pro(p);

  const save = async () => {
    await saveProfile({ ...p, name: p.name.trim() || 'New player', initials: initialsOf(p.name.trim() || 'New player') }, isNew ? 'Created' : 'Edited');
    await reloadProfiles();
    go('players');
  };

  return (
    <Screen title={isNew ? 'New player' : `Edit ${p.name}`} back={() => go('players')}>
      <SharingGuide />
      <Section title="WHO">
        <div className="flex flex-col gap-3">
          <TextField label="Name" value={p.name} set={(v) => up({ name: v })} />
          <div>
            <span className="text-xs text-muted">Pronouns</span>
            <div className="mt-1"><Chips options={[['m', 'He'], ['f', 'She']] as [Gender, string][]} value={p.gender ?? 'm'} set={(g) => up({ gender: g })} label="Pronouns" /></div>
          </div>
          <TextField label="One-line description" value={p.label ?? ''} set={(v) => up({ label: v })} placeholder="e.g. Few hands, played big" />
          <p className="-mt-2 text-xs text-muted">Name, description and type are shared when you send your group.</p>
          <div>
            <span className="text-xs text-muted">Type</span>
            <div className="mt-1"><Chips options={ARCHETYPES} value={p.archetype} set={(v) => up({ archetype: v })} label="Type" /></div>
          </div>
        </div>
      </Section>

      <Section title="STATS">
        <p className="mb-2 text-xs text-muted">1 to 10, and how sure you are of each read. Less sure means {P.his} real play drifts further from it each session. Lock a number to give your group a different one: you play against yours, they get theirs.</p>
        {SLIDER_KEYS.map((k) => (
          <div key={k} className="border-b border-raised-2 py-2.5 last:border-0">
            <div className="flex items-center justify-between gap-2">
              <span>
                <span className="block text-sm font-medium">{SLIDER_LABELS[k]}</span>
                <span className="block text-xs text-muted">{SLIDER_HELP[k]}</span>
              </span>
              <Step label={SLIDER_LABELS[k]} value={p.sliders[k].value} set={(v) => up({ sliders: { ...p.sliders, [k]: { ...p.sliders[k], value: v } } })} />
            </div>
            <div className="mt-1.5 flex items-center justify-between gap-2">
              <Chips options={CONF} value={p.sliders[k].confidence} label={`How sure: ${SLIDER_LABELS[k]}`} set={(c) => up({ sliders: { ...p.sliders, [k]: { ...p.sliders[k], confidence: c } } })} />
              <LockToggle
                what={SLIDER_LABELS[k]}
                on={p.sliders[k].shared !== undefined}
                set={(v) => {
                  const s = { ...p.sliders[k] };
                  if (v) s.shared = s.value;
                  else delete s.shared;
                  up({ sliders: { ...p.sliders, [k]: s } });
                }}
              />
            </div>
            {p.sliders[k].shared !== undefined && (
              <div className="mt-1.5 flex items-center justify-between gap-2 rounded-lg bg-raised px-2 py-1">
                <span className="text-xs text-muted">The group sees</span>
                <Step label={`${SLIDER_LABELS[k]} for the group`} value={p.sliders[k].shared!} set={(v) => up({ sliders: { ...p.sliders, [k]: { ...p.sliders[k], shared: v } } })} />
              </div>
            )}
          </div>
        ))}
        <Toggle label="Hidden drift" help={`${P.His} real settings vary a little from your read each session`} on={p.drift} set={(v) => up({ drift: v })} />
        <Toggle label="Adapts to you" help="Notices your habits during a session (needs skill 6+)" on={p.adapts.enabled} set={(v) => up({ adapts: { ...p.adapts, enabled: v } })} />
        {p.adapts.enabled && p.states.length > 1 && (
          <label className="flex items-center justify-between py-1 text-sm">
            <span>Only when {P.he}'s</span>
            <select
              value={p.adapts.requiresState ?? ''}
              onChange={(e) => up({ adapts: { enabled: true, requiresState: e.target.value || undefined } })}
              className="h-10 rounded-lg border border-line bg-surface px-2"
            >
              <option value="">In any mood</option>
              {p.states.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
            </select>
          </label>
        )}
      </Section>

      <QuirkEditor quirks={p.quirks} set={(quirks) => up({ quirks })} />
      <StateEditor states={p.states} initial={p.initialState} set={(states, initialState) => up({ states, initialState })} />
      <Section title="TALK">
        <div className="flex items-center justify-between">
          <span>
            <span className="block text-sm">Talkativeness</span>
            <span className="block text-xs text-muted">0 is silent, 10 never stops</span>
          </span>
          <Step label="Talkativeness" min={0} max={10} value={Math.round((p.chattiness ?? 0.4) * 10)} set={(v) => up({ chattiness: v / 10 })} />
        </div>
        <div className="mt-3 flex items-center justify-between">
          <span>
            <span className="block text-sm">Remembers {P.his} cards</span>
            <span className="block text-xs text-muted">Low: looks again when a card might have helped (a tell). {p.memory === undefined ? 'Now set from attention and skill.' : ''}</span>
          </span>
          <Step label="Remembers cards" min={1} max={10} value={memoryOf(p, sliderValues(p.sliders))} set={(v) => up({ memory: v })} />
        </div>
        <div className="mt-3 flex items-center justify-between">
          <span>
            <span className="block text-sm">Likes to straddle</span>
            <span className="block text-xs text-muted">0 never, 10 nearly every time {P.he} can. {p.straddle === undefined ? 'Now set from aggro, swagger and looseness.' : ''}</span>
          </span>
          <Step label="Likes to straddle" min={0} max={10} value={straddleKeen(p.straddle, sliderValues(p.sliders))} set={(v) => up({ straddle: v })} />
        </div>
      </Section>
      <BanterEditor banter={p.banter} states={p.states} set={(banter) => up({ banter })} P={P} />

      <div className="sticky bottom-[max(12px,env(safe-area-inset-bottom))] grid grid-cols-[1fr_2fr] gap-2">
        <Btn className="h-14" onClick={() => go('players')}>Cancel</Btn>
        <Btn kind="primary" className="h-14 shadow-lg" onClick={() => void save()}>Save</Btn>
      </div>
    </Screen>
  );
}
