import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { io, type Socket } from 'socket.io-client';
import { toast } from 'sonner';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  api,
  SOCKET_URL,
  type SmashKartHistoryEntry,
  type SmashKartLobby,
  type SmashKartRoom,
  type SmashKartStanding,
} from '@/lib/api';
import { useAuth } from '@/context/AuthContext';
import { PlayError, PlayLoading, PlayShell } from './PlayShell';
import { interpolateSnapshot, renderTrackAndRace } from './smash-kart/renderer';
import {
  playBoostSound,
  playCountdownBeep,
  playFinalLapSiren,
  playPeelHitSound,
} from './smash-kart/sound';
import {
  CENTERLINE,
  formatRaceTime,
  TRACK_H,
  TRACK_W,
  type RaceDiscreteEvent,
  type RaceSnapshot,
  type TimedSnapshot,
} from './smash-kart/types';

export default function SmashKartPlay() {
  const { token, user } = useAuth();
  const [params, setParams] = useSearchParams();
  const queryClient = useQueryClient();
  const roomCodeParam = params.get('room')?.toUpperCase() ?? null;

  const socketRef = useRef<Socket | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const snapshotBufferRef = useRef<TimedSnapshot[]>([]);
  const keysRef = useRef<Set<string>>(new Set());
  const pendingUseItemRef = useRef(false);
  const inputSeqRef = useRef(0);
  const lastSentInputRef = useRef({ throttle: 0, steer: 0 });
  const countdownRef = useRef<number | null>(null);
  const sirenUntilRef = useRef(0);
  const mutedRef = useRef(false);

  const [room, setRoom] = useState<SmashKartRoom | null>(null);
  const [loading, setLoading] = useState(false);
  const [countdown, setCountdown] = useState<number | null>(null);
  const [muted, setMuted] = useState(false);
  const [sirenBanner, setSirenBanner] = useState(false);
  const [joinInput, setJoinInput] = useState('');

  // Create-room form state
  const [maxPlayers, setMaxPlayers] = useState(8);
  const [laps, setLaps] = useState(3);
  const [fillBots, setFillBots] = useState(true);
  const [isPublic, setIsPublic] = useState(true);

  // Live HUD state derived from latest snapshot
  const [hud, setHud] = useState<{
    lap: number;
    pos: number;
    totalKarts: number;
    timeMs: number;
    item: 'boost' | 'peel' | null;
    lastPlaceBoost: boolean;
    localFinishedRank: number | null;
  }>({
    lap: 1,
    pos: 1,
    totalKarts: 5,
    timeMs: 0,
    item: null,
    lastPlaceBoost: false,
    localFinishedRank: null,
  });

  useEffect(() => {
    mutedRef.current = muted;
  }, [muted]);

  const lobbiesQuery = useQuery({
    queryKey: ['smash-kart-lobbies'],
    queryFn: () => api.listSmashKartRooms(token!),
    enabled: Boolean(token) && !room,
    refetchInterval: !room ? 5000 : false,
  });

  const historyQuery = useQuery({
    queryKey: ['smash-kart-history'],
    queryFn: () => api.getSmashKartHistory(token!),
    enabled: Boolean(token) && !room,
    staleTime: 15_000,
  });

  const pushSnapshot = useCallback((snapshot: RaceSnapshot) => {
    const now = performance.now();
    const buf = snapshotBufferRef.current;
    buf.push({ receivedAt: now, snapshot });
    if (buf.length > 8) {
      buf.splice(0, buf.length - 8);
    }

    // Compute live ranking for HUD
    const sorted = [...snapshot.karts].sort((a, b) => {
      if (a.fin !== null && b.fin !== null) return a.fin - b.fin;
      if (a.fin !== null) return -1;
      if (b.fin !== null) return 1;
      if (b.lap !== a.lap) return b.lap - a.lap;
      const aNext = CENTERLINE[a.cp % CENTERLINE.length]!;
      const bNext = CENTERLINE[b.cp % CENTERLINE.length]!;
      const da = a.cp * 1000 - Math.hypot(a.x - aNext.x, a.y - aNext.y);
      const db = b.cp * 1000 - Math.hypot(b.x - bNext.x, b.y - bNext.y);
      return db - da;
    });

    const localIdx = user ? sorted.findIndex((k) => k.userId === user.id) : -1;
    const local = localIdx >= 0 ? sorted[localIdx]! : null;

    setHud({
      lap: local ? local.lap + 1 : 1,
      pos: localIdx >= 0 ? localIdx + 1 : 1,
      totalKarts: snapshot.karts.length,
      timeMs: local?.fin ?? snapshot.t,
      item: local?.item ?? null,
      lastPlaceBoost: Boolean(local?.lp),
      localFinishedRank: local && local.fin !== null ? localIdx + 1 : null,
    });
  }, [user]);

  const connectSocket = useCallback((code: string) => {
    if (!token) return;
    socketRef.current?.disconnect();
    snapshotBufferRef.current = [];
    sirenUntilRef.current = 0;
    setSirenBanner(false);

    const socket = io(`${SOCKET_URL}/games/smash-kart`, {
      transports: ['polling', 'websocket'],
      auth: { token },
    });
    socketRef.current = socket;

    socket.on('connect', () => {
      socket.emit(
        'room:join',
        { code },
        (response: { ok: boolean; room?: SmashKartRoom; snapshot?: RaceSnapshot | null; error?: string }) => {
          if (!response.ok) {
            toast.error(response.error || 'Failed to join Smash Kart room');
            return;
          }
          if (response.room) setRoom(response.room);
          if (response.snapshot) pushSnapshot(response.snapshot);
        },
      );
    });

    socket.on('room:state', (nextRoom: SmashKartRoom) => {
      setRoom(nextRoom);
      if (nextRoom.status === 'LOBBY') {
        snapshotBufferRef.current = [];
        countdownRef.current = null;
        setCountdown(null);
        setSirenBanner(false);
      }
    });

    socket.on('race:countdown', ({ value }: { value: number }) => {
      countdownRef.current = value;
      setCountdown(value);
      playCountdownBeep(false, mutedRef.current);
    });

    socket.on('race:start', ({ snapshot }: { startedAt: number; laps: number; snapshot: RaceSnapshot }) => {
      countdownRef.current = null;
      setCountdown(null);
      sirenUntilRef.current = 0;
      setSirenBanner(false);
      snapshotBufferRef.current = [];
      pushSnapshot(snapshot);
      playCountdownBeep(true, mutedRef.current);
    });

    socket.on('race:snapshot', (snapshot: RaceSnapshot) => {
      pushSnapshot(snapshot);
    });

    socket.on('race:event', ({ events }: { events: RaceDiscreteEvent[] }) => {
      for (const ev of events) {
        if (ev.type === 'FINAL_LAP_SIREN') {
          sirenUntilRef.current = performance.now() + 3500;
          setSirenBanner(true);
          playFinalLapSiren(mutedRef.current);
          setTimeout(() => setSirenBanner(false), 3500);
        } else if (ev.type === 'ITEM_USE' && ev.item === 'boost' && ev.kartId === user?.id) {
          playBoostSound(mutedRef.current);
        } else if (ev.type === 'PEEL_HIT' && ev.kartId === user?.id) {
          playPeelHitSound(mutedRef.current);
        }
      }
    });

    socket.on('race:results', () => {
      void queryClient.invalidateQueries({ queryKey: ['games-leaderboard'] });
      void queryClient.invalidateQueries({ queryKey: ['smash-kart-history'] });
      toast.success('Race complete · leaderboard updated');
    });

    socket.on('room:rematch', ({ code: nextCode }: { code: string }) => {
      toast.info(`Moving to rematch room ${nextCode}`);
      setParams({ room: nextCode });
    });

    socket.on('room:aborted', () => {
      toast.info('Room closed');
      setRoom(null);
      setParams({});
    });
  }, [pushSnapshot, queryClient, setParams, token, user?.id]);

  // Hydrate room from ?room=CODE
  useEffect(() => {
    if (!roomCodeParam || !token) return;
    setLoading(true);
    api.getSmashKartRoom(roomCodeParam, token)
      .then(({ room: fetched }) => {
        setRoom(fetched);
        connectSocket(fetched.code);
      })
      .catch((error) => {
        toast.error(error instanceof Error ? error.message : 'Room not found');
        setParams({});
      })
      .finally(() => setLoading(false));

    return () => {
      socketRef.current?.disconnect();
    };
  }, [connectSocket, roomCodeParam, setParams, token]);

  // Keyboard listeners + 20Hz input emitter while racing
  const sendCurrentInput = useCallback((force = false) => {
    const socket = socketRef.current;
    if (!socket || room?.status !== 'RACING') return;
    const keys = keysRef.current;
    let throttle = 0;
    let steer = 0;
    if (keys.has('arrowup') || keys.has('w')) throttle += 1;
    if (keys.has('arrowdown') || keys.has('s')) throttle -= 0.6;
    if (keys.has('arrowleft') || keys.has('a')) steer -= 1;
    if (keys.has('arrowright') || keys.has('d')) steer += 1;

    const useItem = pendingUseItemRef.current;
    const changed =
      throttle !== lastSentInputRef.current.throttle ||
      steer !== lastSentInputRef.current.steer ||
      useItem;

    if (!changed && !force) return;

    lastSentInputRef.current = { throttle, steer };
    pendingUseItemRef.current = false;
    inputSeqRef.current += 1;
    socket.emit('player:input', {
      seq: inputSeqRef.current,
      throttle,
      steer,
      useItem,
    });
  }, [room?.status]);

  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      const k = e.key.toLowerCase();
      if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' ', 'w', 'a', 's', 'd'].includes(k)) {
        if (room?.status === 'RACING' || room?.status === 'COUNTDOWN') {
          e.preventDefault();
        }
      }
      keysRef.current.add(k);
      if (k === ' ' && !e.repeat) {
        pendingUseItemRef.current = true;
      }
      sendCurrentInput(false);
    };
    const up = (e: KeyboardEvent) => {
      keysRef.current.delete(e.key.toLowerCase());
      sendCurrentInput(false);
    };
    window.addEventListener('keydown', down);
    window.addEventListener('keyup', up);
    return () => {
      window.removeEventListener('keydown', down);
      window.removeEventListener('keyup', up);
    };
  }, [room?.status, sendCurrentInput]);

  useEffect(() => {
    if (room?.status !== 'RACING') return;
    const interval = setInterval(() => sendCurrentInput(true), 50);
    return () => clearInterval(interval);
  }, [room?.status, sendCurrentInput]);

  // 60fps Canvas render loop
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let rafId = 0;
    const loop = (now: number) => {
      const interpolated = interpolateSnapshot(snapshotBufferRef.current, now);
      renderTrackAndRace(ctx, {
        nowMs: now,
        localUserId: user?.id ?? null,
        countdownNum: countdownRef.current,
        sirenActiveUntilMs: sirenUntilRef.current,
        snapshot: interpolated,
      });
      rafId = requestAnimationFrame(loop);
    };
    rafId = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(rafId);
  }, [room?.status, user?.id]);

  const handleCreateRoom = async (overrides?: {
    maxPlayers?: number;
    laps?: number;
    fillBots?: boolean;
    isPublic?: boolean;
  }) => {
    if (!token) return;
    setLoading(true);
    try {
      const res = await api.createSmashKartRoom(token, {
        maxPlayers: overrides?.maxPlayers ?? maxPlayers,
        laps: overrides?.laps ?? laps,
        fillBots: overrides?.fillBots ?? fillBots,
        isPublic: overrides?.isPublic ?? isPublic,
      });
      setRoom(res.room);
      setParams({ room: res.code });
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Failed to create room');
    } finally {
      setLoading(false);
    }
  };

  const handleJoinRoom = async (codeRaw: string) => {
    if (!token) return;
    const code = codeRaw.trim().toUpperCase();
    if (!code) return;
    setLoading(true);
    try {
      const res = await api.joinSmashKartRoom(code, token);
      setRoom(res.room);
      setParams({ room: res.room.code });
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Failed to join room');
    } finally {
      setLoading(false);
    }
  };

  const handleLeaveRoom = () => {
    socketRef.current?.emit('room:leave', {}, () => {
      socketRef.current?.disconnect();
      socketRef.current = null;
      setRoom(null);
      setParams({});
    });
  };

  const handleStartRace = () => {
    socketRef.current?.emit(
      'room:start',
      {},
      (ack: { ok: boolean; error?: string; minPlayers?: number; currentPlayers?: number }) => {
        if (!ack?.ok) {
          if (ack?.error === 'NEED_MORE_PLAYERS') {
            toast.error('Need at least 2 players when AI bots are disabled');
          } else {
            toast.error(ack?.error || 'Could not start race');
          }
        }
      },
    );
  };

  const handleRematch = () => {
    socketRef.current?.emit('room:rematch', {}, (ack: { ok: boolean; code?: string; error?: string }) => {
      if (!ack?.ok) {
        toast.error(ack?.error || 'Failed to create rematch');
      } else if (ack.code) {
        setParams({ room: ack.code });
      }
    });
  };

  const handleCopyInvite = async () => {
    if (!room) return;
    try {
      await navigator.clipboard.writeText(window.location.href);
      toast.success(`Invite link for ${room.code} copied`);
    } catch {
      toast.info(`Share room code: ${room.code}`);
    }
  };

  const isHost = Boolean(room && user && room.hostUserId === user.id);
  const localParticipant = useMemo(
    () => (room && user ? room.participants.find((p) => p.userId === user.id) ?? null : null),
    [room, user],
  );
  const activeHumansCount = useMemo(
    () => (room ? room.participants.filter((p) => p.active).length : 0),
    [room],
  );

  if (!token) {
    return (
      <PlayShell title="SMASH KART" accent="red">
        <PlayError message="Sign in to race." />
      </PlayShell>
    );
  }

  return (
    <PlayShell title="SMASH KART" accent="red">
      <div style={{ display: 'grid', gap: 18 }}>
        {!room && (
          <div style={{ display: 'grid', gap: 20 }}>
            {/* Quick Actions */}
            <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap', alignItems: 'center' }}>
              <button
                className="lb-btn-primary lb-btn-lg"
                disabled={loading}
                onClick={() => void handleCreateRoom({ maxPlayers: 5, fillBots: true, isPublic: false, laps: 3 })}
              >
                ▶ SOLO VS BOTS
              </button>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  void handleJoinRoom(joinInput);
                }}
                style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}
              >
                <input
                  value={joinInput}
                  onChange={(e) => setJoinInput(e.target.value.toUpperCase())}
                  placeholder="ROOM CODE"
                  maxLength={8}
                  className="lb-mono"
                  style={{
                    background: 'transparent',
                    border: '1px solid rgba(255,255,255,0.18)',
                    color: '#fff',
                    padding: '10px 12px',
                    width: 140,
                    letterSpacing: '0.1em',
                  }}
                />
                <button className="lb-btn-ghost" type="submit" disabled={loading || !joinInput.trim()}>
                  JOIN CODE
                </button>
              </form>
            </div>

            {/* Host Multiplayer Room Config */}
            <div
              style={{
                border: '1px solid rgba(255,255,255,0.12)',
                padding: 16,
                background: 'rgba(255,255,255,0.02)',
                display: 'grid',
                gap: 14,
              }}
            >
              <div className="lb-mono" style={{ fontSize: 11, color: 'var(--c-red)' }}>
                // HOST MULTIPLAYER LOBBY (2–12 PLAYERS)
              </div>
              <div style={{ display: 'flex', gap: 16, flexWrap: 'wrap', alignItems: 'center' }}>
                <label className="lb-mono" style={{ fontSize: 12, display: 'flex', alignItems: 'center', gap: 8 }}>
                  MAX PLAYERS
                  <select
                    value={maxPlayers}
                    onChange={(e) => setMaxPlayers(Number(e.target.value))}
                    style={{
                      background: '#111118',
                      color: '#fff',
                      border: '1px solid rgba(255,255,255,0.2)',
                      padding: '6px 10px',
                    }}
                  >
                    {[2, 4, 6, 8, 10, 12].map((n) => (
                      <option key={n} value={n}>{n}</option>
                    ))}
                  </select>
                </label>

                <label className="lb-mono" style={{ fontSize: 12, display: 'flex', alignItems: 'center', gap: 8 }}>
                  LAPS
                  <select
                    value={laps}
                    onChange={(e) => setLaps(Number(e.target.value))}
                    style={{
                      background: '#111118',
                      color: '#fff',
                      border: '1px solid rgba(255,255,255,0.2)',
                      padding: '6px 10px',
                    }}
                  >
                    {[1, 2, 3, 4, 5].map((n) => (
                      <option key={n} value={n}>{n}</option>
                    ))}
                  </select>
                </label>

                <label className="lb-mono" style={{ fontSize: 12, display: 'flex', alignItems: 'center', gap: 6, cursor: 'pointer' }}>
                  <input
                    type="checkbox"
                    checked={fillBots}
                    onChange={(e) => setFillBots(e.target.checked)}
                  />
                  FILL WITH AI BOTS
                </label>

                <label className="lb-mono" style={{ fontSize: 12, display: 'flex', alignItems: 'center', gap: 6, cursor: 'pointer' }}>
                  <input
                    type="checkbox"
                    checked={isPublic}
                    onChange={(e) => setIsPublic(e.target.checked)}
                  />
                  PUBLIC LOBBY
                </label>

                <button
                  className="lb-btn-primary"
                  disabled={loading}
                  onClick={() => void handleCreateRoom()}
                >
                  {loading ? 'CREATING...' : 'CREATE LOBBY'}
                </button>
              </div>
            </div>

            {/* Open Public Lobbies */}
            <div style={{ display: 'grid', gap: 10 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span className="lb-mono" style={{ fontSize: 11, color: 'var(--c-yellow)' }}>
                  // OPEN PUBLIC LOBBIES
                </span>
                <button
                  className="lb-btn-ghost"
                  style={{ fontSize: 11, padding: '4px 10px' }}
                  onClick={() => void lobbiesQuery.refetch()}
                >
                  REFRESH
                </button>
              </div>
              {lobbiesQuery.data?.rooms.length ? (
                <div style={{ display: 'grid', gap: 8 }}>
                  {lobbiesQuery.data.rooms.map((lobby: SmashKartLobby) => (
                    <div
                      key={lobby.code}
                      className="lb-board-row"
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        padding: '10px 14px',
                        gap: 12,
                        flexWrap: 'wrap',
                      }}
                    >
                      <div className="lb-mono" style={{ fontSize: 12 }}>
                        <strong style={{ color: 'var(--c-yellow)' }}>{lobby.code}</strong>
                        <span style={{ color: 'rgba(255,255,255,0.65)', marginLeft: 12 }}>
                          HOST: {lobby.hostName}
                        </span>
                        <span style={{ color: 'rgba(255,255,255,0.5)', marginLeft: 12 }}>
                          {lobby.playerCount}/{lobby.maxPlayers} RACERS · {lobby.laps} LAPS
                          {lobby.fillBots ? ' · BOTS ON' : ' · PVP ONLY'}
                        </span>
                      </div>
                      <button
                        className="lb-btn-primary"
                        style={{ padding: '6px 14px', fontSize: 11 }}
                        onClick={() => void handleJoinRoom(lobby.code)}
                      >
                        JOIN RACE
                      </button>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="lb-mono" style={{ fontSize: 12, color: 'rgba(255,255,255,0.45)' }}>
                  No public lobbies open right now — create one above to invite others.
                </div>
              )}
            </div>

            {/* Persistent Race History */}
            {Boolean(historyQuery.data?.history.length) && (
              <div style={{ display: 'grid', gap: 10 }}>
                <div className="lb-mono" style={{ fontSize: 11, color: 'var(--c-green)' }}>
                  // YOUR RECENT RACES
                </div>
                <div style={{ display: 'grid', gap: 6 }}>
                  {historyQuery.data!.history.slice(0, 6).map((entry: SmashKartHistoryEntry) => (
                    <div
                      key={entry.code}
                      className="lb-board-row"
                      style={{
                        display: 'grid',
                        gridTemplateColumns: '70px 90px 110px 100px 1fr',
                        padding: '8px 12px',
                        fontSize: 12,
                        alignItems: 'center',
                      }}
                    >
                      <span className="lb-mono" style={{ color: 'var(--c-yellow)' }}>
                        {entry.rank ? `P${entry.rank}` : 'DNF'}
                      </span>
                      <span className="lb-mono">{entry.score} PTS</span>
                      <span className="lb-mono" style={{ color: 'rgba(255,255,255,0.7)' }}>
                        {entry.finishTimeMs !== null ? formatRaceTime(entry.finishTimeMs) : '—'}
                      </span>
                      <span className="lb-mono" style={{ color: 'rgba(255,255,255,0.5)' }}>
                        {entry.humanCount}P · {entry.laps}L
                      </span>
                      <button
                        className="lb-mono"
                        style={{
                          background: 'none',
                          border: 'none',
                          color: 'var(--c-blue)',
                          textAlign: 'right',
                          cursor: 'pointer',
                          fontSize: 11,
                        }}
                        onClick={() => setParams({ room: entry.code })}
                      >
                        VIEW {entry.code} →
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}

        {room && (
          <>
            {/* Room Header */}
            <div
              className="lb-mono"
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                flexWrap: 'wrap',
                gap: 10,
                fontSize: 12,
              }}
            >
              <div style={{ display: 'flex', gap: 12, alignItems: 'center', flexWrap: 'wrap' }}>
                <span style={{ color: 'var(--c-yellow)' }}>
                  ROOM <strong>{room.code}</strong>
                </span>
                <span style={{ color: 'rgba(255,255,255,0.6)' }}>
                  {room.status} · {room.laps} LAPS · {room.fillBots ? 'BOTS ON' : 'PVP ONLY'}
                </span>
                {room.status === 'LOBBY' && (
                  <button
                    className="lb-btn-ghost"
                    style={{ fontSize: 11, padding: '4px 10px' }}
                    onClick={() => void handleCopyInvite()}
                  >
                    COPY INVITE
                  </button>
                )}
              </div>
              <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                <button
                  className="lb-btn-ghost"
                  style={{ fontSize: 11, padding: '4px 10px' }}
                  onClick={() => setMuted((m) => !m)}
                >
                  {muted ? '🔇 MUTED' : '🔊 SFX ON'}
                </button>
                <button
                  className="lb-btn-ghost"
                  style={{ fontSize: 11, padding: '4px 10px' }}
                  onClick={handleLeaveRoom}
                >
                  LEAVE
                </button>
              </div>
            </div>

            {/* LOBBY VIEW */}
            {room.status === 'LOBBY' && (
              <div style={{ display: 'grid', gap: 16 }}>
                <div style={{ display: 'grid', gap: 8 }}>
                  <div className="lb-mono" style={{ fontSize: 11, color: 'rgba(255,255,255,0.6)' }}>
                    RACERS ({room.participants.length} / {room.maxPlayers})
                  </div>
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(210px, 1fr))', gap: 10 }}>
                    {room.participants.map((p) => (
                      <div
                        key={p.userId}
                        style={{
                          border: '1px solid rgba(255,255,255,0.14)',
                          padding: '10px 12px',
                          display: 'flex',
                          justifyContent: 'space-between',
                          alignItems: 'center',
                          opacity: p.active ? 1 : 0.45,
                        }}
                      >
                        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                          <span
                            style={{
                              width: 14,
                              height: 14,
                              background: p.color,
                              display: 'inline-block',
                              border: '1px solid rgba(255,255,255,0.4)',
                            }}
                          />
                          <span className="lb-mono" style={{ fontSize: 12 }}>
                            {p.name}
                            {p.userId === room.hostUserId ? ' ★' : ''}
                          </span>
                        </div>
                        <span
                          className="lb-mono"
                          style={{
                            fontSize: 10,
                            color: !p.active
                              ? 'var(--c-red)'
                              : p.ready
                                ? 'var(--c-green)'
                                : 'rgba(255,255,255,0.45)',
                          }}
                        >
                          {!p.active ? 'OFFLINE' : p.ready ? 'READY' : 'WAIT'}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>

                {isHost ? (
                  <div
                    style={{
                      display: 'flex',
                      gap: 14,
                      flexWrap: 'wrap',
                      alignItems: 'center',
                      borderTop: '1px solid rgba(255,255,255,0.08)',
                      paddingTop: 14,
                    }}
                  >
                    <label className="lb-mono" style={{ fontSize: 12, display: 'flex', alignItems: 'center', gap: 6, cursor: 'pointer' }}>
                      <input
                        type="checkbox"
                        checked={room.fillBots}
                        onChange={(e) => socketRef.current?.emit('room:config', { fillBots: e.target.checked })}
                      />
                      FILL WITH AI BOTS
                    </label>
                    <label className="lb-mono" style={{ fontSize: 12, display: 'flex', alignItems: 'center', gap: 6, cursor: 'pointer' }}>
                      <input
                        type="checkbox"
                        checked={room.isPublic}
                        onChange={(e) => socketRef.current?.emit('room:config', { isPublic: e.target.checked })}
                      />
                      PUBLIC LOBBY
                    </label>
                    <label className="lb-mono" style={{ fontSize: 12, display: 'flex', alignItems: 'center', gap: 8 }}>
                      LAPS
                      <select
                        value={room.laps}
                        onChange={(e) => socketRef.current?.emit('room:config', { laps: Number(e.target.value) })}
                        style={{
                          background: '#111118',
                          color: '#fff',
                          border: '1px solid rgba(255,255,255,0.2)',
                          padding: '5px 8px',
                        }}
                      >
                        {[1, 2, 3, 4, 5].map((n) => (
                          <option key={n} value={n}>{n}</option>
                        ))}
                      </select>
                    </label>
                    <button
                      className="lb-btn-primary lb-btn-lg"
                      onClick={handleStartRace}
                      disabled={!room.fillBots && activeHumansCount < 2}
                    >
                      ▶ START RACE
                    </button>
                    {!room.fillBots && activeHumansCount < 2 && (
                      <span className="lb-mono" style={{ fontSize: 11, color: 'var(--c-yellow)' }}>
                        Waiting for at least 2 players (or enable AI bots)
                      </span>
                    )}
                  </div>
                ) : (
                  <div style={{ display: 'flex', gap: 12, alignItems: 'center' }}>
                    <button
                      className="lb-btn-primary"
                      onClick={() => socketRef.current?.emit('room:ready', { ready: !localParticipant?.ready })}
                    >
                      {localParticipant?.ready ? 'UNREADY' : 'MARK READY'}
                    </button>
                    <span className="lb-mono" style={{ fontSize: 12, color: 'rgba(255,255,255,0.55)' }}>
                      Waiting for host to start the race...
                    </span>
                  </div>
                )}
              </div>
            )}

            {/* COUNTDOWN & RACING VIEW */}
            {(room.status === 'COUNTDOWN' || room.status === 'RACING') && (
              <div style={{ display: 'grid', gap: 14 }}>
                <div
                  className="lb-mono"
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    flexWrap: 'wrap',
                    gap: 12,
                    fontSize: 12,
                    color: 'rgba(255,255,255,0.75)',
                  }}
                >
                  <span>
                    LAP <strong style={{ color: 'var(--c-yellow)' }}>{Math.min(room.laps, hud.lap)}</strong> / {room.laps}
                  </span>
                  <span>
                    POS <strong style={{ color: 'var(--c-yellow)' }}>P{hud.pos}</strong> / {hud.totalKarts}
                  </span>
                  <span>
                    TIME <strong style={{ color: 'var(--c-yellow)' }}>{formatRaceTime(hud.timeMs)}</strong>
                  </span>
                  <span>
                    ITEM{' '}
                    <strong
                      style={{
                        color: hud.item === 'boost'
                          ? 'var(--c-green)'
                          : hud.item === 'peel'
                            ? 'var(--c-yellow)'
                            : 'rgba(255,255,255,0.3)',
                      }}
                    >
                      {hud.item === 'boost' ? 'BOOST [SPACE]' : hud.item === 'peel' ? 'PEEL [SPACE]' : '—'}
                    </strong>
                  </span>
                  {hud.lastPlaceBoost && (
                    <span style={{ color: 'var(--c-blue)' }}>⚡ CATCH-UP BOOST</span>
                  )}
                  {sirenBanner && (
                    <span className="ts-blink" style={{ color: 'var(--c-red)', fontWeight: 700 }}>
                      🚨 FINAL LAP!
                    </span>
                  )}
                </div>

                <div
                  style={{
                    position: 'relative',
                    border: '1px solid rgba(255,255,255,0.14)',
                    background: '#0a0a0f',
                    overflow: 'hidden',
                  }}
                >
                  <canvas
                    ref={canvasRef}
                    width={TRACK_W}
                    height={TRACK_H}
                    style={{ display: 'block', width: '100%', height: 'auto', maxWidth: TRACK_W, margin: '0 auto' }}
                  />
                  {countdown !== null && (
                    <div
                      className="lb-mono"
                      style={{
                        position: 'absolute',
                        bottom: 14,
                        left: '50%',
                        transform: 'translateX(-50%)',
                        color: 'var(--c-yellow)',
                        fontSize: 12,
                        letterSpacing: '0.15em',
                      }}
                    >
                      ENGINES READY · {room.laps} LAPS
                    </div>
                  )}
                  {hud.localFinishedRank !== null && room.status === 'RACING' && (
                    <div
                      className="lb-mono"
                      style={{
                        position: 'absolute',
                        top: 12,
                        left: '50%',
                        transform: 'translateX(-50%)',
                        background: 'rgba(10,10,15,0.88)',
                        border: '1px solid var(--c-green)',
                        padding: '8px 16px',
                        fontSize: 12,
                        color: 'var(--c-green)',
                      }}
                    >
                      FINISHED P{hud.localFinishedRank}! Waiting for remaining racers...
                    </div>
                  )}
                </div>

                <div
                  className="lb-mono"
                  style={{
                    display: 'grid',
                    gridTemplateColumns: 'repeat(auto-fit, minmax(160px, 1fr))',
                    gap: 8,
                    fontSize: 11,
                    color: 'rgba(255,255,255,0.5)',
                  }}
                >
                  <div><span style={{ color: 'var(--c-yellow)' }}>↑ W</span> · accelerate</div>
                  <div><span style={{ color: 'var(--c-yellow)' }}>↓ S</span> · reverse</div>
                  <div><span style={{ color: 'var(--c-yellow)' }}>← → A D</span> · steer</div>
                  <div><span style={{ color: 'var(--c-yellow)' }}>SPACE</span> · use item</div>
                </div>
              </div>
            )}

            {/* FINISHED PODIUM VIEW */}
            {room.status === 'FINISHED' && (
              <div style={{ display: 'grid', gap: 16 }}>
                <div>
                  <div className="lb-mono" style={{ color: 'var(--c-red)', fontSize: 11, marginBottom: 6 }}>
                    // race_complete · {room.code}
                  </div>
                  <h2 style={{ fontFamily: '"Audiowide", sans-serif', fontSize: 28, margin: 0 }}>
                    FINAL STANDINGS
                  </h2>
                </div>

                <div style={{ display: 'grid', gap: 8 }}>
                  {room.standings.map((entry: SmashKartStanding) => {
                    const isSelf = user && entry.userId === user.id;
                    return (
                      <div
                        key={entry.id}
                        className="lb-board-row"
                        style={{
                          display: 'grid',
                          gridTemplateColumns: '64px 1fr 110px 110px 90px',
                          padding: '10px 14px',
                          alignItems: 'center',
                          borderColor: isSelf ? 'var(--c-yellow)' : undefined,
                          gap: 8,
                        }}
                      >
                        <span className="lb-mono" style={{ fontSize: 14, color: 'var(--c-yellow)' }}>
                          {entry.rank === 1 ? '🥇 P1' : entry.rank === 2 ? '🥈 P2' : entry.rank === 3 ? '🥉 P3' : `P${entry.rank}`}
                        </span>
                        <span className="lb-mono" style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 13 }}>
                          <span
                            style={{
                              width: 12,
                              height: 12,
                              background: entry.color,
                              display: 'inline-block',
                              flexShrink: 0,
                            }}
                          />
                          <span>
                            {entry.name}
                            {isSelf ? ' (YOU)' : ''}
                          </span>
                        </span>
                        <span className="lb-mono" style={{ fontSize: 12, color: 'rgba(255,255,255,0.7)' }}>
                          {entry.finishTimeMs !== null ? formatRaceTime(entry.finishTimeMs) : 'DNF'}
                        </span>
                        <span className="lb-mono" style={{ fontSize: 11, color: 'rgba(255,255,255,0.5)' }}>
                          {entry.bestLapMs !== null ? `BEST ${formatRaceTime(entry.bestLapMs)}` : '—'}
                        </span>
                        <span className="lb-mono" style={{ fontSize: 12, color: 'var(--c-green)', textAlign: 'right' }}>
                          {entry.score} PTS
                        </span>
                      </div>
                    );
                  })}
                </div>

                <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
                  {isHost && (
                    <button className="lb-btn-primary" onClick={handleRematch}>
                      ▶ REMATCH
                    </button>
                  )}
                  <button
                    className="lb-btn-ghost"
                    onClick={() => {
                      socketRef.current?.disconnect();
                      socketRef.current = null;
                      setRoom(null);
                      setParams({});
                    }}
                  >
                    NEW LOBBY
                  </button>
                  <Link to="/games" className="lb-btn-ghost" style={{ textDecoration: 'none' }}>
                    BACK TO GAMES
                  </Link>
                </div>
              </div>
            )}
          </>
        )}

        {loading && <PlayLoading />}
      </div>
    </PlayShell>
  );
}
