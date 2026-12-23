import type { Namespace, Socket } from 'socket.io';
import { z } from 'zod';
import { prisma, withRetry } from '../../lib/prisma.js';
import { hasEnoughPlayers, pickHost, shouldEndRound } from './roomRules.js';
import { logger } from '../../utils/logger.js';
import { registerGameNamespace, type GameSocket } from '../lib/socketNamespace.js';
import { appendToStrokeLog, canReplaceCanvas, MAX_LOGGED_STROKES } from './strokeLog.js';
import { roomCodeSchema } from '../lib/gameSchemas.js';
import { guessSchema, isCloseGuess, isExactGuess } from './content.js';
import { consumeStrokeBudget } from './strokeBudget.js';
import {
  completeScribblGame,
  getScribblRoom,
  joinScribblRoom,
  publicScribblRoom,
  randomScribblPrompt,
  SCRIBBL_GAME_ID,
  type ScribblRoomState,
} from './state.js';
import { DRAWER_BONUS_POINTS } from './scoring.js';

const pointSchema = z.object({ x: z.number(), y: z.number() });
const singleStrokeSchema = z.object({
  from: pointSchema,
  to: pointSchema,
  color: z.string().max(40),
  size: z.number().min(1).max(80),
  erase: z.boolean().optional(),
});
const strokeSchema = z.object({
  strokes: z.array(singleStrokeSchema).max(30),
});
const replaceStrokesSchema = z.object({
  strokes: z.array(singleStrokeSchema).max(MAX_LOGGED_STROKES),
});
const lastReplaceAtByRoom = new WeakMap<ScribblRoomState, number>();

function roomChannel(code: string): string {
  return `scribbl:${code}`;
}

function emitState(ns: Namespace, room: ScribblRoomState): void {
  ns.to(roomChannel(room.code)).emit('room:state', publicScribblRoom(room));
}

function findDrawer(room: ScribblRoomState) {
  if (!room.currentDrawerId) return null;
  return room.members.find((m) => m.userId === room.currentDrawerId) ?? null;
}

function pickNextDrawer(room: ScribblRoomState): typeof room.members[number] | null {
  const active = room.members.filter((m) => m.active);
  if (active.length === 0) return null;
  if (!room.currentDrawerId) return active[0] ?? null;
  const currentIdx = active.findIndex((m) => m.userId === room.currentDrawerId);
  if (currentIdx === -1) return active[0] ?? null;
  return active[(currentIdx + 1) % active.length] ?? null;
}

async function persistRound(room: ScribblRoomState, promptWord: string, startedAt: number): Promise<void> {
  const drawer = findDrawer(room);
  if (!drawer) return;
  const round = await withRetry(() => prisma.scribblRound.create({
    data: {
      roomId: room.roomId,
      drawerId: drawer.userId,
      promptWord,
      durationSeconds: room.roundDurationSeconds,
      startedAt: new Date(startedAt),
      endedAt: new Date(),
      guesses: {
        create: room.guessesThisRound.map((guess) => ({
          guesserId: guess.userId,
          guess: guess.guess,
          correct: guess.correct,
          pointsAwarded: guess.pointsAwarded,
        })),
      },
    },
    select: { id: true },
  }));
  logger.debug('Persisted Scribbl round', { roomId: room.roomId, roundId: round.id });
}

async function endRound(ns: Namespace, room: ScribblRoomState): Promise<void> {
  if (room.status !== 'ACTIVE' || !room.promptWord || !room.roundStartedAt) return;
  // Claim the round before the first await so a second trigger (timer and last
  // correct guess, or a disconnect) cannot end and persist it twice.
  const word = room.promptWord;
  const startedAt = room.roundStartedAt;
  room.promptWord = null;
  room.roundStartedAt = null;
  if (room.roundTimer) {
    clearTimeout(room.roundTimer);
    room.roundTimer = null;
  }
  await persistRound(room, word, startedAt);
  ns.to(roomChannel(room.code)).emit('round:end', {
    word,
    scores: publicScribblRoom(room).members,
    guesses: room.guessesThisRound,
  });
  room.currentRound += 1;
  const activeMembers = room.members.filter((m) => m.active);
  const totalRounds = room.roundCount * Math.max(1, activeMembers.length);
  if (room.currentRound >= totalRounds || !hasEnoughPlayers(room.members)) {
    await finishGame(ns, room);
    return;
  }
  const next = pickNextDrawer(room);
  room.currentDrawerId = next?.userId ?? null;
  room.nextRoundTimer = setTimeout(() => {
    room.nextRoundTimer = null;
    void startRound(ns, room);
  }, 5000);
  room.nextRoundTimer.unref?.();
}

async function finishGame(ns: Namespace, room: ScribblRoomState): Promise<void> {
  await completeScribblGame(room);
  ns.to(roomChannel(room.code)).emit('game:end', { finalScores: publicScribblRoom(room).members });
  emitState(ns, room);
}

async function startRound(ns: Namespace, room: ScribblRoomState): Promise<void> {
  if (room.status !== 'ACTIVE') return;
  if (!hasEnoughPlayers(room.members)) {
    await finishGame(ns, room);
    return;
  }
  if (!findDrawer(room)?.active) {
    const next = pickNextDrawer(room);
    if (!next) return;
    room.currentDrawerId = next.userId;
  }
  const drawer = findDrawer(room);
  if (!drawer) return;
  const word = await randomScribblPrompt();
  room.promptWord = word;
  room.roundStartedAt = Date.now();
  room.solvedThisRound = new Set<string>();
  room.guessesThisRound = [];
  room.strokeLog = [];
  const drawerSocketIds = await ns.in(roomChannel(room.code)).fetchSockets();
  for (const connected of drawerSocketIds) {
    const socket = connected as unknown as GameSocket;
    if (socket.data.authUser?.id === drawer.userId) {
      connected.emit('round:prompt', { word });
    } else {
      connected.emit('round:start', {
        drawerId: drawer.userId,
        drawerName: drawer.name,
        wordLength: word.length,
        roundDurationSeconds: room.roundDurationSeconds,
      });
    }
  }
  emitState(ns, room);
  room.roundTimer = setTimeout(() => {
    void endRound(ns, room);
  }, room.roundDurationSeconds * 1000);
  room.roundTimer.unref?.();
}

// A player who joins while a round is running needs the round details and the
// drawing so far, because those were only ever broadcast live.
function sendRoundStateToRejoiner(socket: Socket, room: ScribblRoomState, userId: string): void {
  if (room.status !== 'ACTIVE' || !room.promptWord) return;
  const drawer = findDrawer(room);
  if (!drawer) return;
  if (drawer.userId === userId) {
    socket.emit('round:prompt', { word: room.promptWord });
  } else {
    socket.emit('round:start', {
      drawerId: drawer.userId,
      drawerName: drawer.name,
      wordLength: room.promptWord.length,
      roundDurationSeconds: room.roundDurationSeconds,
    });
  }
  socket.emit('canvas:snapshot', { strokes: room.strokeLog });
}

function register(ns: Namespace): void {
  ns.on('connection', (socket) => {
    const gameSocket = socket as GameSocket;
    const authUser = gameSocket.data.authUser;
    if (!authUser) {
      socket.disconnect(true);
      return;
    }

    socket.on('room:join', async (payload: unknown, ack?: (response: unknown) => void) => {
      try {
        const parsed = z.object({ code: roomCodeSchema }).safeParse(payload);
        if (!parsed.success) {
          ack?.({ ok: false, error: 'VALIDATION_ERROR' });
          return;
        }
        const room = await joinScribblRoom({
          code: parsed.data.code,
          user: { id: authUser.id, name: authUser.name },
        });
        gameSocket.data.roomCode = room.code;
        await socket.join(roomChannel(room.code));
        emitState(ns, room);
        sendRoundStateToRejoiner(socket, room, authUser.id);
        ack?.({ ok: true, room: publicScribblRoom(room) });
      } catch (error) {
        ack?.({ ok: false, error: error instanceof Error ? error.message : 'ROOM_JOIN_FAILED' });
      }
    });

    socket.on('room:start', async (_payload: unknown, ack?: (response: unknown) => void) => {
      const room = gameSocket.data.roomCode ? await getScribblRoom(gameSocket.data.roomCode) : null;
      if (!room || room.hostUserId !== authUser.id || room.status !== 'LOBBY') {
        ack?.({ ok: false, error: 'NOT_HOST_OR_NOT_LOBBY' });
        return;
      }
      const activeCount = room.members.filter((m) => m.active).length;
      if (activeCount < 2) {
        ack?.({ ok: false, error: 'NEED_MORE_PLAYERS', minPlayers: 2, currentPlayers: activeCount });
        return;
      }
      ack?.({ ok: true });
      room.status = 'ACTIVE';
      await withRetry(() => prisma.scribblRoom.update({
        where: { id: room.roomId },
        data: { status: 'ACTIVE', startedAt: new Date() },
        select: { id: true },
      }));
      await startRound(ns, room);
    });

    socket.on('canvas:stroke', async (payload: unknown) => {
      const room = gameSocket.data.roomCode ? await getScribblRoom(gameSocket.data.roomCode) : null;
      if (!room || room.status !== 'ACTIVE') return;
      const drawer = findDrawer(room);
      if (!drawer || drawer.userId !== authUser.id) return;
      const parsed = strokeSchema.safeParse(payload);
      if (!parsed.success) return;
      const now = Date.now();
      const { allowed, budget } = consumeStrokeBudget(
        { tokens: room.strokeBudget, updatedAt: room.strokeBudgetUpdatedAt },
        parsed.data.strokes.length,
        now,
      );
      room.strokeBudget = budget.tokens;
      room.strokeBudgetUpdatedAt = budget.updatedAt;
      // Drop excess silently; client sees no stroke from itself or others
      if (!allowed) return;
      socket.to(roomChannel(room.code)).emit('canvas:stroke', parsed.data);
      room.strokeLog = appendToStrokeLog(room.strokeLog, parsed.data.strokes);
    });

    socket.on('canvas:clear', async () => {
      const room = gameSocket.data.roomCode ? await getScribblRoom(gameSocket.data.roomCode) : null;
      if (!room || findDrawer(room)?.userId !== authUser.id) return;
      socket.to(roomChannel(room.code)).emit('canvas:clear');
      room.strokeLog = [];
    });

    socket.on('canvas:replace', async (payload: unknown) => {
      const room = gameSocket.data.roomCode ? await getScribblRoom(gameSocket.data.roomCode) : null;
      if (!room || room.status !== 'ACTIVE' || findDrawer(room)?.userId !== authUser.id) return;
      const now = Date.now();
      if (!canReplaceCanvas(lastReplaceAtByRoom.get(room), now)) return;
      const parsed = replaceStrokesSchema.safeParse(payload);
      if (!parsed.success) return;
      lastReplaceAtByRoom.set(room, now);
      room.strokeLog = parsed.data.strokes;
      socket.to(roomChannel(room.code)).emit('canvas:snapshot', { strokes: room.strokeLog });
    });

    socket.on('guess:submit', async (payload: unknown, ack?: (response: unknown) => void) => {
      const room = gameSocket.data.roomCode ? await getScribblRoom(gameSocket.data.roomCode) : null;
      if (!room || room.status !== 'ACTIVE' || !room.promptWord || !room.roundStartedAt) return;
      const drawer = findDrawer(room);
      if (!drawer || drawer.userId === authUser.id || room.solvedThisRound.has(authUser.id)) {
        ack?.({ ok: true, ignored: true });
        return;
      }
      const parsed = guessSchema.safeParse(payload);
      if (!parsed.success) {
        ack?.({ ok: false, error: 'VALIDATION_ERROR' });
        return;
      }
      if (isExactGuess(room.promptWord, parsed.data.guess)) {
        const elapsed = Date.now() - room.roundStartedAt;
        const remainingMs = Math.max(0, room.roundDurationSeconds * 1000 - elapsed);
        const pointsAwarded = Math.round((remainingMs / (room.roundDurationSeconds * 1000)) * 100);
        const guesser = room.members.find((member) => member.userId === authUser.id);
        if (guesser) guesser.score += pointsAwarded;
        drawer.score += DRAWER_BONUS_POINTS;
        room.solvedThisRound.add(authUser.id);
        room.guessesThisRound.push({
          userId: authUser.id,
          guess: parsed.data.guess,
          correct: true,
          pointsAwarded,
        });
        ns.to(roomChannel(room.code)).emit('guess:correct', { byName: authUser.name, pointsAwarded });
        if (shouldEndRound({ members: room.members, drawerId: drawer.userId, solvedUserIds: room.solvedThisRound })) {
          await endRound(ns, room);
        }
        ack?.({ ok: true, correct: true, pointsAwarded });
        return;
      }
      room.guessesThisRound.push({
        userId: authUser.id,
        guess: parsed.data.guess,
        correct: false,
        pointsAwarded: 0,
      });
      if (isCloseGuess(room.promptWord, parsed.data.guess)) {
        ns.to(roomChannel(room.code)).emit('guess:close', { byName: authUser.name });
      } else {
        ns.to(roomChannel(room.code)).emit('guess:message', { byName: authUser.name, guess: parsed.data.guess });
      }
      ack?.({ ok: true, correct: false });
    });

    socket.on('disconnect', async () => {
      const room = gameSocket.data.roomCode ? await getScribblRoom(gameSocket.data.roomCode) : null;
      const member = room?.members.find((entry) => entry.userId === authUser.id);
      if (!room || !member) return;
      member.active = false;
      if (room.status === 'LOBBY' && room.hostUserId === authUser.id) {
        const nextHostId = pickHost(room.members, authUser.id);
        if (nextHostId) {
          room.hostUserId = nextHostId;
        } else {
          room.status = 'ABORTED';
          await withRetry(() => prisma.scribblRoom.update({
            where: { id: room.roomId },
            data: { status: 'ABORTED', endedAt: new Date() },
            select: { id: true },
          }));
          ns.to(roomChannel(room.code)).emit('room:aborted');
        }
      }
      emitState(ns, room);
      if (
        room.status === 'ACTIVE' &&
        shouldEndRound({ members: room.members, drawerId: room.currentDrawerId, solvedUserIds: room.solvedThisRound })
      ) {
        endRound(ns, room).catch((error) => {
          logger.error('Failed to end Scribbl round after disconnect', {
            code: room.code,
            error: error instanceof Error ? error.message : String(error),
          });
        });
      }
    });
  });
}

export function registerScribblSocket(): void {
  try {
    registerGameNamespace({ gameId: SCRIBBL_GAME_ID, register });
  } catch (error) {
    logger.error('Failed to register Scribbl namespace', {
      error: error instanceof Error ? error.message : String(error),
    });
  }
}
