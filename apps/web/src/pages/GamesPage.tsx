import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import { useQuery } from '@tanstack/react-query';
import { PageShell } from '@/components/tesseract/PageShell';
import { Brackets } from '@/components/tesseract/Brackets';
import { Header } from '@/components/layout/Header';
import { Footer } from '@/components/layout/Footer';
import { api, type CatalogGame } from '@/lib/api';

export const DEFAULT_CATALOG_GAMES: CatalogGame[] = [
  {
    id: 'smash-kart',
    title: 'Smash Kart',
    description: 'Top-down kart racing with items and catch-up boosts.',
    category: 'multiplayer',
    accent: 'red',
    players: '2-12',
    hot: true,
    backendReady: true,
    rules: [
      '3 laps per race',
      'Items spawn every 15 seconds',
      'Last place gets a speed boost',
      'Final lap triggers siren',
    ],
    plays: 1240,
    live: 4,
  },
  {
    id: 'scribbl',
    title: 'Scribbl',
    description: 'Take turns drawing a word while everyone else guesses.',
    category: 'party',
    accent: 'yellow',
    players: '4-16',
    hot: true,
    backendReady: true,
    rules: [
      '80 seconds per round',
      'Faster guess = more points',
      'Artist earns points per correct guess',
      '3 rounds by default',
    ],
    plays: 3890,
    live: 12,
  },
  {
    id: 'type-wars',
    title: 'Type Wars',
    description: 'Race other players to finish a passage first.',
    category: 'multiplayer',
    accent: 'yellow',
    players: '2-6',
    hot: false,
    backendReady: true,
    rules: [
      'Short duel rounds',
      'Accuracy and speed both matter',
      'Best of three determines winner',
      'Lag compensation is server-side',
    ],
    plays: 990,
    live: 6,
  },
];

function formatPlays(value: number): string {
  return new Intl.NumberFormat('en-IN').format(value);
}

function GameCard({ game }: { game: CatalogGame }) {
  return (
    <motion.div
      layout
      initial={{ opacity: 0, y: 16 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: -8 }}
      whileHover={{ y: -4, boxShadow: `0 0 24px var(--c-${game.accent})22` }}
      transition={{ duration: 0.2 }}
      style={{ border: '1px solid rgba(255,255,255,0.1)', background: 'var(--bg-1)' }}
    >
      <div
        style={{
          height: 120,
          position: 'relative',
          overflow: 'hidden',
          background: 'var(--bg-2)',
          borderBottom: '1px solid rgba(255,255,255,0.06)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        <span
          style={{
            fontFamily: '"Audiowide", sans-serif',
            fontSize: '48px',
            color: `var(--c-${game.accent})`,
            opacity: 0.3,
          }}
        >
          {game.title.charAt(0)}
        </span>

        {game.hot && (
          <motion.div
            style={{
              position: 'absolute',
              top: 10,
              right: 10,
              padding: '3px 8px',
              background: 'var(--c-red)',
              fontSize: 12,
              letterSpacing: '0.02em',
              color: '#fff',
            }}
          >
            Popular
          </motion.div>
        )}
        {game.live > 0 && (
          <div
            style={{
              position: 'absolute',
              top: 10,
              left: 10,
              display: 'flex',
              alignItems: 'center',
              gap: 6,
              padding: '3px 8px',
              background: 'rgba(94,255,122,0.15)',
              border: '1px solid rgba(94,255,122,0.3)',
              fontSize: 12,
              letterSpacing: '0.02em',
              color: 'var(--c-green)',
            }}
          >
            <span
              style={{
                width: 5,
                height: 5,
                borderRadius: '50%',
                background: 'var(--c-green)',
                display: 'inline-block',
              }}
            />
            {game.live} playing
          </div>
        )}
      </div>

      <div style={{ padding: 20 }}>
        <div
          className="lb-mono"
          style={{ fontSize: 12, color: `var(--c-${game.accent})`, letterSpacing: '0.02em', marginBottom: 8 }}
        >
          {game.category.charAt(0).toUpperCase() + game.category.slice(1)}
        </div>
        <h3 style={{ fontFamily: '"Audiowide", sans-serif', fontSize: '14px', letterSpacing: '0.02em', marginBottom: 8 }}>
          {game.title}
        </h3>
        <p style={{ fontSize: '12px', color: 'rgba(255,255,255,0.55)', lineHeight: 1.6, marginBottom: 12 }}>
          {game.description}
        </p>
        <div
          className="lb-mono"
          style={{ fontSize: 12, color: 'rgba(255,255,255,0.35)', marginBottom: 16, display: 'flex', gap: 16 }}
        >
          <span>
            <strong style={{ color: 'rgba(255,255,255,0.6)' }}>{game.players}</strong> players
          </span>
          <span>
            <strong style={{ color: 'rgba(255,255,255,0.6)' }}>{formatPlays(game.plays)}</strong> plays
          </span>
        </div>
        {!game.backendReady && (
          <div
            className="lb-mono"
            style={{
              fontSize: 12,
              color: 'var(--c-yellow)',
              border: '1px solid rgba(255,217,59,0.3)',
              padding: '4px 8px',
              marginBottom: 12,
              display: 'inline-block',
            }}
          >
            Coming soon
          </div>
        )}
        <div style={{ display: 'flex', gap: 8 }}>
          <Link
            to={game.backendReady ? `/games/${game.id}/play` : `/games/${game.id}`}
            className="lb-btn-primary"
            style={{ flex: 1, textAlign: 'center', textDecoration: 'none', fontSize: '11px', padding: '9px 12px' }}
            aria-disabled={!game.backendReady}
          >
            PLAY
          </Link>
          <Link
            to={`/games/${game.id}`}
            className="lb-btn-ghost"
            style={{ flex: 1, textAlign: 'center', textDecoration: 'none', fontSize: '11px', padding: '9px 12px' }}
          >
            DETAILS
          </Link>
        </div>
      </div>
    </motion.div>
  );
}

export default function GamesPage() {
  const [activeCategory, setActiveCategory] = useState('all');

  const { data, isLoading, error } = useQuery({
    queryKey: ['games-catalog'],
    queryFn: () => api.getGames(),
    staleTime: 1000 * 60,
  });

  const games = data?.games && data.games.length > 0 ? data.games : DEFAULT_CATALOG_GAMES;

  const categories = useMemo(() => ([
    { id: 'all', label: 'All games', accent: 'yellow' as const, count: games.length },
    { id: 'multiplayer', label: 'Multiplayer', accent: 'red' as const, count: games.filter((g) => g.category === 'multiplayer').length },
    { id: 'party', label: 'Party', accent: 'yellow' as const, count: games.filter((g) => g.category === 'party').length },
    { id: 'solo', label: 'Solo', accent: 'green' as const, count: games.filter((g) => g.category === 'solo').length },
    { id: 'esports', label: 'Esports', accent: 'blue' as const, count: games.filter((g) => g.category === 'esports').length },
  ]), [games]);

  const filtered = activeCategory === 'all'
    ? games
    : games.filter((g) => g.category === activeCategory);

  return (
    <PageShell>
      <Header />

      <section style={{ padding: 'clamp(36px, 5vw, 64px) clamp(18px, 4vw, 56px) clamp(28px, 4vw, 40px)', position: 'relative', zIndex: 2 }}>
        <h1 style={{ fontFamily: '"Audiowide", sans-serif', fontSize: 'clamp(32px, 6vw, 52px)', letterSpacing: '0.02em', marginBottom: 12 }}>
          GAMES
        </h1>
        <p className="lb-sub" style={{ marginBottom: 32, maxWidth: 480 }}>
          {isLoading && !games.length ? 'Loading games...' : 'Play in the browser, alone or in a room with friends.'}
        </p>

        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          {categories.map((cat) => (
            <button
              key={cat.id}
              onClick={() => setActiveCategory(cat.id)}
              className={activeCategory === cat.id ? 'lb-btn-primary' : 'lb-btn-ghost'}
              style={{ fontSize: '11px', padding: '8px 16px', display: 'flex', alignItems: 'center', gap: 8 }}
            >
              <span>{cat.label}</span>
              <span className="lb-mono" style={{ fontSize: 12, opacity: 0.7 }}>
                {cat.count}
              </span>
            </button>
          ))}
        </div>
      </section>

      <section style={{ padding: '0 clamp(18px, 4vw, 56px) 80px' }}>
        {error && games.length === 0 && (
          <Brackets accent="red" style={{ padding: 28, marginBottom: 24 }}>
            <p className="lb-mono" style={{ fontSize: '11px', color: 'var(--c-red)' }}>
              Could not load games: {error instanceof Error ? error.message : 'unknown error'}
            </p>
          </Brackets>
        )}

        {isLoading ? (
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(280px, 1fr))', gap: 16 }}>
            {Array.from({ length: 6 }).map((_, i) => (
              <div
                key={i}
                style={{
                  border: '1px solid rgba(255,255,255,0.08)',
                  background: 'var(--bg-1)',
                  height: 270,
                  position: 'relative',
                  overflow: 'hidden',
                }}
              >
                <div
                  style={{
                    position: 'absolute',
                    inset: 0,
                    background:
                      'linear-gradient(90deg, transparent, rgba(255,255,255,0.04), transparent)',
                    backgroundSize: '200% 100%',
                    animation: 'ts-shimmer 1.8s infinite',
                  }}
                />
              </div>
            ))}
          </div>
        ) : (
          <AnimatePresence mode="popLayout">
            <motion.div
              layout
              style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(280px, 1fr))', gap: 16 }}
            >
              {filtered.map((game) => (
                <GameCard key={game.id} game={game} />
              ))}
            </motion.div>
          </AnimatePresence>
        )}

        {!isLoading && filtered.length === 0 && (
          <Brackets accent="blue" style={{ padding: 40, textAlign: 'center', marginTop: 32 }}>
            <p className="lb-mono" style={{ color: 'rgba(255,255,255,0.4)', fontSize: '12px' }}>
              No games in this category yet.
            </p>
          </Brackets>
        )}
      </section>

      <Footer />
    </PageShell>
  );
}
