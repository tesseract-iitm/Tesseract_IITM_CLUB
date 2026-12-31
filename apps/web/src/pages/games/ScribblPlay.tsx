import { useCallback, useEffect, useRef, useState, type PointerEvent } from 'react';
import { useSearchParams } from 'react-router-dom';
import { io, type Socket } from 'socket.io-client';
import { toast } from 'sonner';
import { api, SOCKET_URL, type GameParticipant, type ScribblRoom } from '@/lib/api';
import { useAuth } from '@/context/AuthContext';
import {
  BRUSH_COLORS,
  BRUSH_SIZES,
  CANVAS_HEIGHT,
  CANVAS_WIDTH,
  clearCanvas,
  drawSegments,
  farEnough,
  toCanvasPoint,
} from '@/lib/scribblCanvas';
import { createStrokeBuffer, type StrokePoint, type StrokeSegment } from '@/lib/strokeBuffer';
import { PlayError, PlayShell } from './PlayShell';
import { Countdown } from './scribbl/Countdown';
import { ScribblChat, type ChatEntry } from './scribbl/ScribblChat';

// Where the current turn stands, from this player's point of view.
type Turn =
  | { phase: 'waiting' }
  | { phase: 'choosing'; drawerName: string; words: string[] | null; endsAt: number }
  | { phase: 'drawing'; word: string; endsAt: number }
  | { phase: 'guessing'; mask: string; solved: boolean; endsAt: number }
  | { phase: 'ended'; word: string };

const MAX_CHAT_ENTRIES = 100;
const CONNECT_TIMEOUT_MS = 8000;

const joinErrorMessages: Record<string, string> = {
  ROOM_NOT_FOUND: 'Room not found.',
  ROOM_ALREADY_STARTED: 'This game has already started.',
};

const startErrorMessages: Record<string, string> = {
  NEED_MORE_PLAYERS: 'At least 2 players are needed to start.',
};

export default function ScribblPlay() {
  const { token, user } = useAuth();
  const [params, setParams] = useSearchParams();
  const socketRef = useRef<Socket | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const lastPointRef = useRef<StrokePoint | null>(null);
  const strokeIdRef = useRef(0);
  const historyRef = useRef<StrokeSegment[]>([]);
  const strokeBufferRef = useRef<ReturnType<typeof createStrokeBuffer> | null>(null);
  const chatIdRef = useRef(0);
  const [room, setRoom] = useState<ScribblRoom | null>(null);
  const [turn, setTurn] = useState<Turn>({ phase: 'waiting' });
  const [chat, setChat] = useState<ChatEntry[]>([]);
  const [finalScores, setFinalScores] = useState<GameParticipant[] | null>(null);
  const [brushColor, setBrushColor] = useState<string>(BRUSH_COLORS[0].value);
  const [brushSize, setBrushSize] = useState<number>(BRUSH_SIZES[1]);
  const [eraser, setEraser] = useState(false);
  const code = params.get('room');

  const getStrokeBuffer = () => {
    strokeBufferRef.current ??= createStrokeBuffer({
      send: (strokes) => socketRef.current?.emit('canvas:stroke', { strokes }),
    });
    return strokeBufferRef.current;
  };

  const redraw = () => {
    clearCanvas(canvasRef.current);
    drawSegments(canvasRef.current, historyRef.current);
  };

  // The canvas mounts when the game starts, which can be after a snapshot arrives.
  const attachCanvas = useCallback((canvas: HTMLCanvasElement | null) => {
    canvasRef.current = canvas;
    clearCanvas(canvas);
    drawSegments(canvas, historyRef.current);
  }, []);

  // The room code in the URL is the only thing that opens a connection, so
  // creating, joining and opening a shared link all connect exactly once.
  useEffect(() => {
    if (!code || !token) return undefined;

    const addChat = (entry: Omit<ChatEntry, 'id'>) => {
      chatIdRef.current += 1;
      const id = chatIdRef.current;
      setChat((current) => [...current, { ...entry, id }].slice(-MAX_CHAT_ENTRIES));
    };
    const resetCanvas = () => {
      lastPointRef.current = null;
      historyRef.current = [];
      clearCanvas(canvasRef.current);
    };

    const socket = io(`${SOCKET_URL}/games/scribbl`, {
      transports: ['websocket', 'polling'],
      timeout: CONNECT_TIMEOUT_MS,
      auth: { token },
    });
    socketRef.current = socket;
    let connectionLost = false;

    socket.on('connect', () => {
      if (connectionLost) {
        connectionLost = false;
        toast.success('Reconnected.');
      }
      socket.emit('room:join', { code }, (response?: { ok?: boolean; error?: string }) => {
        if (response?.ok === false) {
          toast.error(joinErrorMessages[response.error ?? ''] ?? 'Could not join the room.');
          setRoom(null);
          setParams({});
        }
      });
    });
    socket.on('connect_error', () => {
      // Some proxies block WebSocket upgrades. Start from polling on the next try.
      socket.io.opts.transports = ['polling', 'websocket'];
    });
    socket.on('disconnect', (reason: string) => {
      if (reason === 'io client disconnect') return;
      connectionLost = true;
      toast.warning('Connection lost. Reconnecting...');
    });
    socket.on('room:state', (nextRoom: ScribblRoom) => setRoom(nextRoom));

    socket.on('round:choosing', ({ drawerName, words, remainingMs, resumed }: { drawerName: string; words: string[] | null; remainingMs: number; resumed: boolean }) => {
      resetCanvas();
      setTurn({ phase: 'choosing', drawerName, words, endsAt: Date.now() + remainingMs });
      if (!resumed) addChat({ kind: 'system', text: words ? 'Your turn to draw. Choose a word.' : `${drawerName} is choosing a word.` });
    });
    socket.on('round:prompt', ({ word, remainingMs, resumed }: { word: string; remainingMs: number; resumed: boolean }) => {
      resetCanvas();
      setTurn({ phase: 'drawing', word, endsAt: Date.now() + remainingMs });
      if (!resumed) addChat({ kind: 'system', text: `You are drawing "${word}".` });
    });
    socket.on('round:start', ({ drawerName, wordMask, remainingMs, solved, resumed }: { drawerName: string; wordMask: string; remainingMs: number; solved: boolean; resumed: boolean }) => {
      resetCanvas();
      setTurn({ phase: 'guessing', mask: wordMask, solved, endsAt: Date.now() + remainingMs });
      if (!resumed) addChat({ kind: 'system', text: `${drawerName} is drawing now.` });
    });

    socket.on('canvas:stroke', ({ strokes }: { strokes: StrokeSegment[] }) => {
      historyRef.current.push(...strokes);
      drawSegments(canvasRef.current, strokes);
    });
    socket.on('canvas:clear', resetCanvas);
    socket.on('canvas:undo', ({ strokeId }: { strokeId: number }) => {
      historyRef.current = historyRef.current.filter((segment) => segment.strokeId !== strokeId);
      redraw();
    });
    socket.on('canvas:snapshot', ({ strokes }: { strokes: StrokeSegment[] }) => {
      historyRef.current = strokes;
      strokeIdRef.current = strokes.reduce((highest, segment) => Math.max(highest, segment.strokeId), strokeIdRef.current);
      redraw();
    });

    socket.on('guess:message', ({ byName, guess }: { byName: string; guess: string }) => addChat({ kind: 'message', author: byName, text: guess }));
    socket.on('guess:close', ({ byName, guess }: { byName: string; guess?: string }) => addChat({ kind: 'close', text: guess ? `"${guess}" is close!` : `${byName} is close.` }));
    socket.on('guess:correct', ({ byName, pointsAwarded }: { byName: string; pointsAwarded: number }) => addChat({ kind: 'correct', text: `${byName} guessed the word! +${pointsAwarded}` }));
    socket.on('round:end', ({ word }: { word: string }) => {
      lastPointRef.current = null;
      setTurn({ phase: 'ended', word });
      addChat({ kind: 'system', text: `The word was "${word}".` });
    });
    socket.on('game:end', ({ finalScores: nextScores }: { finalScores: GameParticipant[] }) => {
      setFinalScores(nextScores);
      setTurn({ phase: 'waiting' });
      toast.success('Scribbl game complete');
    });
    socket.on('game:error', () => toast.error('Words could not be loaded, so the game has ended.'));
    socket.on('room:aborted', () => {
      toast.error('Room closed because the host left the lobby.');
      setRoom(null);
      setParams({});
    });

    return () => {
      socket.disconnect();
      if (socketRef.current === socket) socketRef.current = null;
      historyRef.current = [];
      setTurn({ phase: 'waiting' });
      setChat([]);
    };
    // setParams changes identity with the URL and must not reopen the connection.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [code, token]);

  const createRoom = async () => {
    if (!token) return;
    try {
      const response = await api.createScribblRoom(token);
      setFinalScores(null);
      setRoom(response.room);
      setParams({ room: response.room.code });
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Could not create a room.');
    }
  };

  const joinRoom = async (roomCode: string) => {
    if (!token || !roomCode.trim()) return;
    try {
      const response = await api.joinScribblRoom(roomCode.trim().toUpperCase(), token);
      setFinalScores(null);
      setRoom(response.room);
      setParams({ room: response.room.code });
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Could not join the room.');
    }
  };

  const leaveRoom = () => {
    setRoom(null);
    setFinalScores(null);
    setParams({});
  };

  const startGame = () => {
    socketRef.current?.emit('room:start', {}, (response?: { ok?: boolean; error?: string }) => {
      if (response?.ok === false) toast.error(startErrorMessages[response.error ?? ''] ?? 'Could not start the game.');
    });
  };

  const isDrawer = turn.phase === 'drawing';

  const addSegment = (from: StrokePoint, to: StrokePoint) => {
    const segment: StrokeSegment = {
      strokeId: strokeIdRef.current,
      from,
      to,
      color: brushColor,
      size: brushSize,
      erase: eraser,
    };
    drawSegments(canvasRef.current, [segment]);
    historyRef.current.push(segment);
    getStrokeBuffer().add(segment);
  };

  const beginStroke = (event: PointerEvent<HTMLCanvasElement>) => {
    if (!isDrawer || !event.isPrimary || event.button !== 0) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    strokeIdRef.current += 1;
    const point = toCanvasPoint(event.currentTarget.getBoundingClientRect(), event.clientX, event.clientY);
    lastPointRef.current = point;
    addSegment(point, point);
  };

  const moveStroke = (event: PointerEvent<HTMLCanvasElement>) => {
    if (!isDrawer || !event.isPrimary || !lastPointRef.current) return;
    const rect = event.currentTarget.getBoundingClientRect();
    // Browsers merge fast movements into one event; the merged points keep curves smooth.
    const merged = event.nativeEvent.getCoalescedEvents?.() ?? [];
    for (const { clientX, clientY } of merged.length > 0 ? merged : [event.nativeEvent]) {
      const point = toCanvasPoint(rect, clientX, clientY);
      if (!farEnough(lastPointRef.current, point)) continue;
      addSegment(lastPointRef.current, point);
      lastPointRef.current = point;
    }
  };

  const endStroke = () => {
    if (!lastPointRef.current) return;
    lastPointRef.current = null;
    getStrokeBuffer().flush();
  };

  const undoStroke = () => {
    const last = historyRef.current[historyRef.current.length - 1];
    if (!last) return;
    getStrokeBuffer().flush();
    historyRef.current = historyRef.current.filter((segment) => segment.strokeId !== last.strokeId);
    redraw();
    socketRef.current?.emit('canvas:undo', { strokeId: last.strokeId });
  };

  const clearDrawing = () => {
    getStrokeBuffer().flush();
    historyRef.current = [];
    clearCanvas(canvasRef.current);
    socketRef.current?.emit('canvas:clear');
  };

  const sendChat = useCallback((text: string) => {
    socketRef.current?.emit('guess:submit', { guess: text }, (response?: { ok?: boolean; correct?: boolean }) => {
      if (response?.ok === false) toast.error('Your message was not sent.');
      if (response?.correct) setTurn((current) => (current.phase === 'guessing' ? { ...current, solved: true } : current));
    });
  }, []);

  if (!token) {
    return (
      <PlayShell title="SCRIBBL" accent="orange">
        <PlayError message="Sign in to play." />
      </PlayShell>
    );
  }

  const isHost = room?.hostUserId === user?.id;
  const solved = turn.phase === 'guessing' && turn.solved;
  const chatPlaceholder = isDrawer
    ? 'You are drawing'
    : solved
      ? 'You guessed the word'
      : turn.phase === 'guessing'
        ? 'Type your guess'
        : 'Type a message';

  return (
    <PlayShell title="SCRIBBL" accent="orange">
      <div style={{ display: 'grid', gap: 18 }}>
        {!room && (
          <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
            <button className="lb-btn-primary" type="button" onClick={() => void createRoom()}>
              CREATE ROOM
            </button>
            <form
              onSubmit={(event) => {
                event.preventDefault();
                const value = new FormData(event.currentTarget).get('code');
                if (typeof value === 'string') void joinRoom(value);
              }}
              style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}
            >
              <input
                name="code"
                placeholder="ROOM CODE"
                className="lb-mono"
                style={{ background: 'transparent', color: 'white', border: '1px solid rgba(255,255,255,0.16)', padding: 10 }}
              />
              <button className="lb-btn-ghost" type="submit">JOIN</button>
            </form>
          </div>
        )}

        {room && (
          <>
            <div className="lb-mono" style={{ color: 'var(--c-orange)', fontSize: 12 }}>
              ROOM {room.code} · {room.status}
              {room.status === 'ACTIVE' && ` · TURN ${room.currentRound + 1}`}
              {room.status === 'ACTIVE' && room.drawerName ? ` · DRAWER ${room.drawerName}` : ''}
            </div>
            <div className="scribbl-layout">
              <section style={{ minWidth: 0, display: 'grid', gap: 12, alignContent: 'start' }}>
                {room.status === 'LOBBY' && (
                  <div style={{ display: 'grid', gap: 12, justifyItems: 'start' }}>
                    <p className="lb-mono" style={{ color: 'rgba(255,255,255,0.62)', fontSize: 12, margin: 0 }}>
                      Share code {room.code}. {isHost ? 'Start when at least 2 players are here.' : 'Drawing starts when the host begins.'}
                    </p>
                    {isHost && <button className="lb-btn-primary" type="button" onClick={startGame}>START DRAWING</button>}
                  </div>
                )}

                {room.status === 'ACTIVE' && (
                  <>
                    <div className="scribbl-status lb-mono">
                      <span className="scribbl-word">
                        {turn.phase === 'drawing' && `DRAW: ${turn.word}`}
                        {turn.phase === 'guessing' && (
                          <span aria-label={`Word with ${turn.mask.replace(/[^_]/g, '').length} letters`}>{turn.mask.split('').join(' ')}</span>
                        )}
                        {turn.phase === 'choosing' && (turn.words ? 'CHOOSE A WORD' : `${turn.drawerName} IS CHOOSING`)}
                        {turn.phase === 'ended' && `THE WORD WAS: ${turn.word}`}
                        {turn.phase === 'waiting' && 'WAITING FOR THE NEXT TURN'}
                      </span>
                      {'endsAt' in turn && <Countdown key={turn.endsAt} endsAt={turn.endsAt} />}
                    </div>
                    <div className="scribbl-stage">
                      <canvas
                        ref={attachCanvas}
                        className="scribbl-canvas"
                        width={CANVAS_WIDTH}
                        height={CANVAS_HEIGHT}
                        data-native-cursor={isDrawer ? '' : undefined}
                        aria-label="Drawing canvas"
                        onPointerDown={beginStroke}
                        onPointerMove={moveStroke}
                        onPointerUp={endStroke}
                        onPointerCancel={endStroke}
                      />
                      {turn.phase === 'choosing' && (
                        <div className="scribbl-overlay">
                          <p className="lb-mono">{turn.words ? 'Choose a word to draw' : `${turn.drawerName} is choosing a word...`}</p>
                          {turn.words && (
                            <div className="scribbl-words">
                              {turn.words.map((option) => (
                                <button key={option} className="lb-btn-primary" type="button" onClick={() => socketRef.current?.emit('word:choose', { word: option })}>
                                  {option}
                                </button>
                              ))}
                            </div>
                          )}
                        </div>
                      )}
                      {turn.phase === 'ended' && (
                        <div className="scribbl-overlay">
                          <p className="lb-mono">The word was <strong>{turn.word}</strong></p>
                          <p className="lb-mono scribbl-overlay-note">Next turn starts automatically.</p>
                        </div>
                      )}
                    </div>
                    {isDrawer && (
                      <div className="scribbl-tools">
                        <div className="scribbl-swatches" role="group" aria-label="Brush colour">
                          {BRUSH_COLORS.map(({ name, value }) => (
                            <button
                              key={value}
                              type="button"
                              className="scribbl-swatch"
                              aria-label={name}
                              title={name}
                              aria-pressed={!eraser && brushColor === value}
                              style={{ background: value }}
                              onClick={() => { setBrushColor(value); setEraser(false); }}
                            />
                          ))}
                          <input
                            type="color"
                            className="scribbl-custom-color"
                            aria-label="Custom colour"
                            title="Custom colour"
                            value={brushColor}
                            onChange={(event) => { setBrushColor(event.target.value); setEraser(false); }}
                          />
                        </div>
                        <div className="scribbl-swatches" role="group" aria-label="Brush size">
                          {BRUSH_SIZES.map((size) => (
                            <button
                              key={size}
                              type="button"
                              className="scribbl-size"
                              aria-label={`Brush size ${size}`}
                              aria-pressed={brushSize === size}
                              onClick={() => setBrushSize(size)}
                            >
                              <span style={{ width: size * 0.7 + 2, height: size * 0.7 + 2 }} />
                            </button>
                          ))}
                        </div>
                        <div className="scribbl-swatches">
                          <button className={`lb-btn-sm ${eraser ? 'lb-btn-primary' : 'lb-btn-ghost'}`} type="button" aria-pressed={eraser} onClick={() => setEraser((value) => !value)}>ERASER</button>
                          <button className="lb-btn-ghost lb-btn-sm" type="button" onClick={undoStroke}>UNDO</button>
                          <button className="lb-btn-ghost lb-btn-sm" type="button" onClick={clearDrawing}>CLEAR</button>
                        </div>
                      </div>
                    )}
                  </>
                )}

                {finalScores && (
                  <div style={{ border: '1px solid rgba(255,255,255,0.1)', padding: 20, textAlign: 'center' }}>
                    <h2 style={{ margin: '0 0 12px', color: 'var(--c-yellow)' }}>FINAL PODIUM</h2>
                    <div style={{ display: 'grid', gap: 8 }}>
                      {[...finalScores].sort((a, b) => (b.score ?? 0) - (a.score ?? 0)).map((member, index) => (
                        <div key={member.userId} className="lb-mono" style={{ display: 'flex', justifyContent: 'space-between', color: index === 0 ? 'var(--c-yellow)' : 'rgba(255,255,255,0.72)' }}>
                          <span>{index + 1}. {member.name}</span>
                          <span>{member.score ?? 0}</span>
                        </div>
                      ))}
                    </div>
                    <button className="lb-btn-primary" type="button" style={{ marginTop: 16 }} onClick={leaveRoom}>NEW GAME</button>
                  </div>
                )}
              </section>

              <aside className="scribbl-side">
                <div className="scribbl-panel lb-mono">
                  <p className="scribbl-panel-title">SCOREBOARD</p>
                  {room.members.map((member) => (
                    <div key={member.userId} className={`scribbl-score${member.active === false ? ' is-away' : ''}`}>
                      <span>{member.name}{member.userId === user?.id ? ' (you)' : ''}</span>
                      <span>{member.score ?? 0}</span>
                    </div>
                  ))}
                </div>
                <ScribblChat entries={chat} placeholder={chatPlaceholder} disabled={isDrawer || solved} onSend={sendChat} />
              </aside>
            </div>
          </>
        )}
      </div>
    </PlayShell>
  );
}
