import { useEffect } from 'react';
import { useApp } from '../store/app';
import { Home } from './Home';
import { Roster } from './Roster';
import { Table } from './Table';
import { Results } from './Results';
import { Players } from './Players';
import { Data } from './Data';

export function App() {
  const { ready, screen, init } = useApp();
  useEffect(() => { void init(); }, [init]);
  if (!ready) return <div className="flex h-dvh items-center justify-center font-display text-muted">Shuffling…</div>;
  switch (screen) {
    case 'roster': return <Roster />;
    case 'table': return <Table />;
    case 'results': return <Results />;
    case 'players': return <Players />;
    case 'data': return <Data />;
    default: return <Home />;
  }
}
