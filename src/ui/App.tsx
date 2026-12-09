import { useEffect } from 'react';
import { useApp } from '../store/app';
import { Home } from './Home';
import { Roster } from './Roster';
import { Table } from './Table';
import { Results } from './Results';
import { Players } from './Players';
import { Data } from './Data';
import { Progress } from './Progress';
import { Hero } from './Hero';
import { Broke } from './Bankroll';
import { ProfileEditor } from './editor/ProfileEditor';
import { LogHand } from './LogHand';
import { Luck } from './Luck';
import { Drills } from './Drills';
import { History } from './History';
import { Leaks } from './Leaks';
import { DescribeGroup } from './DescribeGroup';
import { Season } from './Season';
import { Casino } from './Casino';

export function App() {
  const { ready, screen, init } = useApp();
  useEffect(() => { void init(); }, [init]);
  if (!ready) return <div className="flex h-dvh items-center justify-center font-display text-muted">Shuffling…</div>;
  switch (screen) {
    case 'season': return <Season />;
    case 'casino': return <Casino />;
    case 'roster': return <Roster />;
    case 'table': return <Table />;
    case 'results': return <Results />;
    case 'players': return <Players />;
    case 'data': return <Data />;
    case 'progress': return <Progress />;
    case 'hero': return <Hero />;
    case 'broke': return <Broke />;
    case 'editor': return <ProfileEditor />;
    case 'logHand': return <LogHand />;
    case 'luck': return <Luck />;
    case 'drills': return <Drills />;
    case 'history': return <History />;
    case 'leaks': return <Leaks />;
    case 'describe': return <DescribeGroup />;
    default: return <Home />;
  }
}
