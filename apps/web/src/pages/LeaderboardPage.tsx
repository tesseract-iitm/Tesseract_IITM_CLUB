import { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { PageShell } from '@/components/tesseract/PageShell';
import { Brackets } from '@/components/tesseract/Brackets';
import { Header } from '@/components/layout/Header';
import { Footer } from '@/components/layout/Footer';
import { useAuth } from '@/context/AuthContext';
import { api, type GamesLeaderboardRange } from '@/lib/api';

const ROW_COLORS = ['red', 'yellow', 'green', 'blue', 'purple', 'orange'] as const;

interface GameTab {
  id: string;
  label: string;
}

const GAME_TABS: GameTab[] = [
  { id: 'overall', label: 'OVERALL' },
  { id: 'smash-kart', label: 'SMASH KART' },
  { id: 'type-wars', label: 'TYPE WARS' },
  { id: 'scribbl', label: 'SCRIBBL' },
];

const RANGE_TABS: { id: GamesLeaderboardRange; label: string }[] = [
  { id: 'all', label: 'ALL TIME' },
  { id: 'month', label: 'THIS MONTH' },
  { id: 'week', label: 'THIS WEEK' },
];

export default function LeaderboardPage() {
  const { user } = useAuth();
  const [activeGame, setActiveGame] = useState<string>('overall');
  const [range, setRange] = useState<GamesLeaderboardRange>('all');

  const gameParam = activeGame === 'overall' ? undefined : activeGame;

  const { data, isLoading } = useQuery({
    queryKey: ['games-leaderboard', activeGame, range],
    queryFn: () => api.getGamesLeaderboard({ game: gameParam, range, limit: 50 }),
    staleTime: 1000 * 60,
  });

  const leaderboard = useMemo(() => data?.leaderboard ?? [], [data?.leaderboard]);
  const top3 = leaderboard.slice(0, 3);
  const rest = leaderboard.slice(3, 12);
  const userIdx = useMemo(
    () => leaderboard.findIndex((e) => e.user.id === user?.id),
    [leaderboard, user?.id],
  );
  const userEntry = userIdx >= 0 ? leaderboard[userIdx] : null;
  const isOverall = activeGame === 'overall';
  const scoreLabel = isOverall ? 'POINTS' : 'BEST';

  return (
    <PageShell>
      <Header />

      <section style={{ padding: '56px clamp(18px, 4vw, 56px) 28px', position: 'relative', zIndex: 2 }}>
        <h1 style={{ fontFamily: '"Audiowide", sans-serif', fontSize: 'clamp(28px, 6vw, 48px)', letterSpacing: '0.02em', marginBottom: 12 }}>
          LEADERBOARD
        </h1>
        <p className="lb-sub" style={{ maxWidth: 560 }}>
          Points from every game played on the site. Filter by game or
          timeframe.
        </p>
      </section>

      {/* Game filter chips */}
      <section style={{ padding: '0 clamp(18px, 4vw, 56px) 12px', position: 'relative', zIndex: 2 }}>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
          {GAME_TABS.map((tab) => {
            const isActive = tab.id === activeGame;
            return (
              <button
                key={tab.id}
                onClick={() => setActiveGame(tab.id)}
                className="lb-mono"
                style={{
                  padding: '8px 14px',
                  border: isActive ? '1px solid var(--c-yellow)' : '1px solid rgba(255,255,255,0.12)',
                  background: isActive ? 'rgba(255,217,59,0.08)' : 'transparent',
                  color: isActive ? 'var(--c-yellow)' : 'rgba(255,255,255,0.75)',
                  fontSize: '11px',
                  letterSpacing: '0.02em',
                  cursor: 'pointer',
                  textTransform: 'uppercase',
                }}
              >
                {tab.label}
              </button>
            );
          })}
        </div>
      </section>

      {/* Time range chips */}
      <section style={{ padding: '0 clamp(18px, 4vw, 56px) 32px', position: 'relative', zIndex: 2 }}>
        <div style={{ display: 'flex', gap: 8 }}>
          {RANGE_TABS.map((tab) => {
            const isActive = tab.id === range;
            return (
              <button
                key={tab.id}
                onClick={() => setRange(tab.id)}
                className="lb-mono"
                style={{
                  padding: '6px 12px',
                  border: isActive ? '1px solid var(--c-green)' : '1px solid rgba(255,255,255,0.1)',
                  background: 'transparent',
                  color: isActive ? 'var(--c-green)' : 'rgba(255,255,255,0.55)',
                  fontSize: 12,
                  letterSpacing: '0.02em',
                  cursor: 'pointer',
                  textTransform: 'uppercase',
                }}
              >
                {tab.label}
              </button>
            );
          })}
        </div>
      </section>

      {/* Podium — top 3 */}
      {top3.length >= 1 && (
        <section style={{ padding: '0 clamp(18px, 4vw, 56px) 48px', position: 'relative', zIndex: 2 }}>
          <div style={{ display: 'flex', alignItems: 'flex-end', justifyContent: 'center', gap: 12, maxWidth: 640, margin: '0 auto' }}>
            {top3[1] && (
              <div style={{ flex: '1 1 0', minWidth: 0, textAlign: 'center' }}>
                <Brackets accent="yellow" style={{ padding: '24px 10px', paddingTop: 32 }}>
                  <div className="lb-rank-pill lb-mono" style={{ marginBottom: 8, fontSize: '14px' }}>2</div>
                  <div style={{ width: 52, height: 52, borderRadius: '50%', background: 'rgba(255,217,59,0.15)', border: '2px solid rgba(255,217,59,0.4)', display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto 12px', fontFamily: '"Audiowide", sans-serif', fontSize: '20px', color: 'var(--c-yellow)' }}>
                    {top3[1].user.name.charAt(0).toUpperCase()}
                  </div>
                  <div style={{ fontFamily: '"Audiowide", sans-serif', fontSize: '12px', marginBottom: 4 }}>{top3[1].user.name}</div>
                  <div className="lb-mono" style={{ fontSize: '11px', color: 'var(--c-yellow)' }}>
                    {(isOverall ? top3[1].totalScore : top3[1].bestScore).toLocaleString()} {scoreLabel.toLowerCase()}
                  </div>
                </Brackets>
              </div>
            )}
            {top3[0] && (
              <div style={{ flex: '1.2 1 0', minWidth: 0, textAlign: 'center' }}>
                <Brackets accent="yellow" style={{ padding: '32px 12px', paddingTop: 48 }}>
                  <div className="lb-rank-pill lb-mono" style={{ marginBottom: 8, fontSize: '18px', color: 'var(--c-yellow)' }}>1</div>
                  <div style={{ width: 64, height: 64, borderRadius: '50%', background: 'rgba(255,217,59,0.15)', border: '2px solid rgba(255,217,59,0.4)', display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto 12px', fontFamily: '"Audiowide", sans-serif', fontSize: '26px', color: 'var(--c-yellow)' }}>
                    {top3[0].user.name.charAt(0).toUpperCase()}
                  </div>
                  <div style={{ fontFamily: '"Audiowide", sans-serif', fontSize: '14px', marginBottom: 4 }}>{top3[0].user.name}</div>
                  <div className="lb-mono" style={{ fontSize: '13px', color: 'var(--c-yellow)' }}>
                    {(isOverall ? top3[0].totalScore : top3[0].bestScore).toLocaleString()} {scoreLabel.toLowerCase()}
                  </div>
                </Brackets>
              </div>
            )}
            {top3[2] && (
              <div style={{ flex: '1 1 0', minWidth: 0, textAlign: 'center' }}>
                <Brackets accent="green" style={{ padding: '24px 10px', paddingTop: 24 }}>
                  <div className="lb-rank-pill lb-mono" style={{ marginBottom: 8, fontSize: '14px' }}>3</div>
                  <div style={{ width: 52, height: 52, borderRadius: '50%', background: 'rgba(255,217,59,0.15)', border: '2px solid rgba(255,217,59,0.4)', display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto 12px', fontFamily: '"Audiowide", sans-serif', fontSize: '20px', color: 'var(--c-green)' }}>
                    {top3[2].user.name.charAt(0).toUpperCase()}
                  </div>
                  <div style={{ fontFamily: '"Audiowide", sans-serif', fontSize: '12px', marginBottom: 4 }}>{top3[2].user.name}</div>
                  <div className="lb-mono" style={{ fontSize: '11px', color: 'var(--c-green)' }}>
                    {(isOverall ? top3[2].totalScore : top3[2].bestScore).toLocaleString()} {scoreLabel.toLowerCase()}
                  </div>
                </Brackets>
              </div>
            )}
          </div>
        </section>
      )}

      {/* Ranks 4-12 table */}
      <section style={{ padding: '0 clamp(18px, 4vw, 56px) 48px', position: 'relative', zIndex: 2 }}>
        <Brackets>
          <div>
            <div className="lb-score-grid">
              {['#', 'Player', scoreLabel, 'Plays'].map((h) => (
                <span key={h} className="lb-mono" style={{ fontSize: 12, letterSpacing: '0.02em', color: 'var(--fg-mute)' }}>{h}</span>
              ))}
            </div>

            {isLoading ? (
              <div style={{ padding: '32px 20px', textAlign: 'center' }}>
                <p className="lb-mono" style={{ fontSize: '11px', color: 'var(--c-green)' }}>Loading...</p>
              </div>
            ) : leaderboard.length === 0 ? (
              <div style={{ padding: '32px 20px', textAlign: 'center' }}>
                <p className="lb-mono" style={{ fontSize: '11px', color: 'rgba(255,255,255,0.3)' }}>No scores yet. Play a game to get on the board.</p>
              </div>
            ) : (
              rest.map((entry, i) => {
                const rank = i + 4;
                const color = ROW_COLORS[rank % ROW_COLORS.length];
                const primary = isOverall ? entry.totalScore : entry.bestScore;
                return (
                  <div key={entry.user.id} className={`lb-score-grid lb-row-${color}`}>
                    <span className="lb-mono lb-rank-pill">{rank}</span>
                    <span className="lb-board-player">
                      <span className={`lb-avatar-chip lb-c-${color}`} />
                      {entry.user.name}
                    </span>
                    <span className="lb-mono lb-board-score">{primary.toLocaleString()}</span>
                    <span className="lb-mono lb-dim">{entry.sessions}</span>
                  </div>
                );
              })
            )}
          </div>
        </Brackets>
      </section>

      {user && userEntry && (
        <section style={{ padding: '0 clamp(18px, 4vw, 56px) 80px', position: 'relative', zIndex: 2 }}>
          <Brackets tag="Your position" accent="green">
            <div className="lb-score-grid">
              <span className="lb-mono lb-rank-pill" style={{ color: 'var(--c-green)' }}>
                {userIdx + 1}
              </span>
              <span className="lb-board-player">
                <span className="lb-avatar-chip lb-c-green" />
                {userEntry.user.name} <span className="lb-mono" style={{ color: 'var(--c-green)', fontSize: 12 }}>(you)</span>
              </span>
              <span className="lb-mono lb-board-score">
                {(isOverall ? userEntry.totalScore : userEntry.bestScore).toLocaleString()}
              </span>
              <span className="lb-mono lb-green">{userEntry.sessions}</span>
            </div>
          </Brackets>
        </section>
      )}

      <Footer />
    </PageShell>
  );
}
