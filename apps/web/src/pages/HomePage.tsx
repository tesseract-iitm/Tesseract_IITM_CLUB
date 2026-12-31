import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import { Brackets, TesseractHero } from '@/components/tesseract';
import { Layout } from '@/components/layout/Layout';
import { useAuth } from '@/context/AuthContext';
import { api } from '@/lib/api';
import { processImageUrl } from '@/lib/imageUtils';
import { getUpcomingSaavanEvents } from '@/data/saavanEvents';

const MODULES = [
  {
    t: 'MINI-GAMES',
    d: 'Quick riddles, puzzles and typing races for the break between lectures.',
    href: '/games',
    cta: 'Play now',
  },
  {
    t: 'MULTIPLAYER',
    d: 'Create a room for Scribbl or Smash Kart and share the code with your friends.',
    href: '/games',
    cta: 'Create a room',
  },
  {
    t: 'EVENTS',
    d: 'Tournaments, game nights and community challenges through the term.',
    href: '/events',
    cta: 'See events',
  },
  {
    t: 'LEADERBOARD',
    d: 'Points from every game add up on one leaderboard.',
    href: '/leaderboard',
    cta: 'See rankings',
  },
];

const ROW_COLORS = ['red', 'yellow', 'green', 'blue', 'purple'] as const;
const EVENT_ACCENTS = ['red', 'yellow', 'blue'] as const;

function formatEventDay(d: string): string {
  return new Date(d).toLocaleDateString('en-US', { day: '2-digit', month: 'short' }).toUpperCase();
}

function formatEventTime(d: string): string {
  return new Date(d).toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', hour12: false });
}

export default function HomePage() {
  const { user } = useAuth();

  const { data: homeData } = useQuery({
    queryKey: ['homepage'],
    queryFn: api.getHomePageData,
    staleTime: 1000 * 60 * 5,
  });
  const { data: leaderData } = useQuery({
    queryKey: ['leaderboard-peek'],
    queryFn: () => api.getGamesLeaderboard({ limit: 5 }),
    staleTime: 1000 * 60,
  });
  const leaderRows = leaderData?.leaderboard ?? [];

  const stats = homeData?.stats;
  const upcomingEvents = getUpcomingSaavanEvents();

  return (
    <Layout>
      <section className="lb-hero">
        <div className="lb-hero-left">
          <div className="lb-hero-label">Official Esports Society, IIT Madras BS</div>
          <h1 className="lb-headline">
            <span className="lb-h-line">A PLACE TO</span>
            <span className="lb-h-line lb-h-accent">PLAY, PAUSE,</span>
            <span className="lb-h-line">AND BELONG.</span>
          </h1>
          <p className="lb-sub">
            Play tournaments, casual games, quizzes and puzzles with other students from the
            IIT Madras BS programme.
          </p>

          <div className="lb-cta-row">
            {user ? (
              <>
                <Link to="/dashboard" className="lb-btn-primary lb-btn-lg">DASHBOARD</Link>
                <Link to="/games" className="lb-btn-ghost lb-btn-lg">BROWSE GAMES</Link>
              </>
            ) : (
              <>
                <Link to="/join" className="lb-btn-primary lb-btn-lg">JOIN TESSERACT</Link>
                <Link to="/games" className="lb-btn-ghost lb-btn-lg">BROWSE GAMES</Link>
              </>
            )}
          </div>

          <Brackets>
            <div className="lb-telemetry">
              <div className="lb-tel-row">
                <span className="lb-tel-k">Members</span>
                <span className="lb-tel-v">{stats?.members?.toLocaleString() ?? '-'}</span>
              </div>
              <div className="lb-tel-row">
                <span className="lb-tel-k">Events</span>
                <span className="lb-tel-v">{stats?.events ?? '-'}</span>
              </div>
              <div className="lb-tel-row">
                <span className="lb-tel-k">Upcoming</span>
                <span className="lb-tel-v">{upcomingEvents.length}</span>
              </div>
              <div className="lb-tel-row">
                <span className="lb-tel-k">Achievements</span>
                <span className="lb-tel-v">{stats?.achievements ?? '-'}</span>
              </div>
            </div>
          </Brackets>
        </div>

        <motion.div
          className="lb-hero-right"
          initial={{ opacity: 0, scale: 0.92 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ duration: 0.8, ease: 'easeOut' }}
        >
          <TesseractHero size={460} speed={1} glow={false} />
        </motion.div>
      </section>

      <section className="lb-modules">
        <div className="lb-sect-head">
          <div>
            <h2 className="lb-section-title">WHAT WE DO</h2>
          </div>
        </div>

        <div className="lb-module-grid">
          {MODULES.map((m) => (
            <Link key={m.t} to={m.href} className="lb-module-wrap">
              <Brackets>
                <div className="lb-module">
                  <h3 className="lb-module-title">{m.t}</h3>
                  <p className="lb-module-desc">{m.d}</p>
                  <div className="lb-module-link">{m.cta}</div>
                </div>
              </Brackets>
            </Link>
          ))}
        </div>
      </section>

      <section className="lb-board-section" style={{ paddingBottom: 0 }}>
        <div className="lb-sect-head">
          <div>
            <div className="lb-kicker">Saavan 2026</div>
            <h2 className="lb-section-title">UPCOMING EVENTS</h2>
          </div>
          <Link to="/events" className="lb-kicker-right" style={{ color: 'var(--c-yellow)' }}>View all</Link>
        </div>
        <Brackets>
          {upcomingEvents.length > 0 ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              {upcomingEvents.slice(0, 4).map((event, index) => {
                const accent = EVENT_ACCENTS[index % EVENT_ACCENTS.length];
                const eventTag = event.eventType || 'Event';
                const posterUrl = event.imageUrl ? processImageUrl(event.imageUrl, 'poster-card') : null;
                return (
                  <Link
                    key={event.id}
                    to={`/events/${event.slug || event.id}`}
                    className={`lb-c-${accent} group relative overflow-hidden`}
                    style={{
                      padding: 0,
                      border: '1px solid var(--line)',
                      borderRadius: 8,
                      textDecoration: 'none',
                    }}
                  >
                    {posterUrl && (
                      <div className="relative overflow-hidden" style={{ aspectRatio: '16/9' }}>
                        <img
                          src={posterUrl}
                          alt={event.title}
                          className="w-full h-full object-cover object-top transition-transform duration-500"
                          loading="lazy"
                          onError={(e) => {
                            (e.target as HTMLImageElement).style.display = 'none';
                          }}
                        />
                        <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/40 to-transparent group-hover:from-black/70 transition-colors" />
                      </div>
                    )}
                    <div className="absolute inset-0 z-10 p-4 flex flex-col justify-end">
                      <div className="font-display text-base mb-1" style={{ color: 'var(--acc)', letterSpacing: '0.04em' }}>
                        {formatEventDay(event.startDate)}
                      </div>
                      <div className="lb-mono text-xs mb-2" style={{ color: 'var(--fg-mute)' }}>
                        {formatEventTime(event.startDate)} · {eventTag}
                      </div>
                      <div className="font-display text-sm" style={{ color: 'var(--fg)', letterSpacing: '0.04em' }}>
                        {event.title}
                      </div>
                    </div>
                  </Link>
                );
              })}
            </div>
          ) : (
            <div
              className="lb-mono"
              style={{ padding: '24px 20px', textAlign: 'center', color: 'var(--fg-mute)', fontSize: 12 }}
            >
              No upcoming events right now.
            </div>
          )}
        </Brackets>
      </section>

      <section className="lb-board-section">
        <div className="lb-sect-head">
          <div>
            <h2 className="lb-section-title">TOP PLAYERS</h2>
          </div>
          <Link to="/leaderboard" className="lb-kicker-right" style={{ color: 'var(--c-yellow)' }}>Full leaderboard</Link>
        </div>
        <Brackets>
          <div className="lb-board">
            <div className="lb-board-head">
              <span>RANK</span>
              <span>PLAYER</span>
              <span>PLAYS</span>
              <span>POINTS</span>
            </div>
            {leaderRows.length > 0 ? (
              leaderRows.slice(0, 5).map((entry, i) => {
                const c = ROW_COLORS[i % ROW_COLORS.length];
                return (
                  <div
                    key={entry.user.id}
                    className={`lb-board-row lb-row-${c}${i === 0 ? ' lb-board-row-top' : ''}`}
                  >
                    <span className="lb-mono lb-rank-pill">{i + 1}</span>
                    <span className="lb-board-player">
                      <span className={`lb-avatar-chip lb-c-${c}`} />
                      {entry.user.name}
                    </span>
                    <span className="lb-mono lb-dim">{entry.sessions}</span>
                    <span className="lb-mono lb-board-score">{entry.totalScore.toLocaleString()}</span>
                  </div>
                );
              })
            ) : (
              <div
                className="lb-mono"
                style={{ padding: '32px 20px', textAlign: 'center', color: 'var(--fg-mute)', fontSize: 12 }}
              >
                No scores yet. Play a game to get on the board.
              </div>
            )}
          </div>
        </Brackets>
      </section>

      <section className="lb-join">
        <Brackets>
          <div className="lb-join-inner">
            <h2 className="lb-join-title">
              JOIN WITH YOUR <span className="lb-h-accent">INSTITUTE EMAIL</span>
            </h2>
            <p className="lb-sub" style={{ margin: '0 auto 24px', maxWidth: 540 }}>
              Sign in with your @ds, @es, @mg or @ae IIT Madras BS Google account. You do not need a
              separate password.
            </p>
            {user ? (
              <Link to="/dashboard" className="lb-btn-primary lb-btn-lg">GO TO DASHBOARD</Link>
            ) : (
              <Link to="/join" className="lb-btn-primary lb-btn-lg">JOIN TESSERACT</Link>
            )}
          </div>
        </Brackets>
      </section>

    </Layout>
  );
}
