import { lazy } from 'react';
import { Link, useParams } from 'react-router-dom';
import { PlayShell } from './PlayShell';

const TypeWarsPlay = lazy(() => import('@/pages/games/TypeWarsPlay'));
const ScribblPlay = lazy(() => import('@/pages/games/ScribblPlay'));
const SmashKartPlay = lazy(() => import('@/pages/games/SmashKartPlay'));

export default function GamePlayRouter() {
  const { id } = useParams<{ id: string }>();

  switch (id) {
    case 'type-wars':
      return <TypeWarsPlay />;
    case 'scribbl':
      return <ScribblPlay />;
    case 'smash-kart':
      return <SmashKartPlay />;
    default:
      return (
        <PlayShell title="GAME NOT FOUND" accent="red">
          <p className="lb-mono" style={{ color: 'rgba(255,255,255,0.62)', fontSize: 12, marginTop: 0 }}>
            This game does not have a custom play surface yet.
          </p>
          <Link to="/games" className="lb-btn-primary" style={{ textDecoration: 'none' }}>
            BACK TO GAMES
          </Link>
        </PlayShell>
      );
  }
}
