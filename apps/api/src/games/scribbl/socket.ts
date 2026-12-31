import type { Namespace } from 'socket.io';
import { z } from 'zod';
import { prisma, withRetry } from '../../lib/prisma.js';
import { hasEnoughPlayers, pickHost, pickNextDrawer, shouldEndRound } from './roomRules.js';
import { logger } from '../../utils/logger.js';
import { registerGameNamespace, type GameSocket } from '../lib/socketNamespace.js';
import { appendToStrokeLog, removeStroke } from './strokeLog.js';
import { roomCodeSchema } from '../lib/gameSchemas.js';
import { guessSchema, isCloseGuess, isExactGuess } from './content.js';
import { consumeStrokeBudget } from './strokeBudget.js';
import {
  clearRoomTimers,
  completeScribblGame,
  getScribblRoom,
  joinScribblRoom,
  publicScribblRoom,
  SCRIBBL_GAME_ID,
  scribblRooms,
  scribblWordOptions,
  type ScribblRoomState,
} from './state.js';
import { DRAWER_BONUS_POINTS } from './scoring.js';
import { maskWord, WORD_CHOICE_SECONDS } from './wordChoice.js';

const pointSchema = z.object({ x: z.number(), y: z.number() });
const strokeIdSchema = z.number().int().min(0);
const singleStrokeSchema = z.object({
  strokeId: strokeIdSchema,
  from: pointSchema,
  to: pointSchema,
  color: z.string().max(40),
  size: z.number().min(1).max(80),
  erase: z.boolean().optional(),
});
const strokeSchema = z.object({
  strokes: z.array(singleStrokeSchema).max(30),
});
const undoSchema = z.object({ strokeId: strokeIdSchema });
const wordChoiceSchema = z.object({ word: z.string().max(80) });

const NEXT_ROUND_DELAY_MS = 5000;
// A page refresh or a short network drop should not cost a player their place.
const DISCONNECT_GRACE_MS = 8000;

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

function socketsInRoom(ns: Namespace, room: ScribblRoomState): GameSocket[] {
  const ids = ns.adapter.rooms.get(roomChannel(room.code)) ?? new Set<string>();
  return [...ids].flatMap((id) => (ns.sockets.get(id) as GameSocket | undefined) ?? []);
}

function isConnected(ns: Namespace, room: ScribblRoomState, userId: string): boolean {
  return socketsInRoom(ns, room).some((socket) => socket.data.authUser?.id === userId);
}

async function persistRound(room: ScribblRoomState, promptWord: string, startedAt: number): Promise<void> {
  const drawer = findDrawer(room);
  if (!drawer) return;
  // Built up front because the room moves on to the next round while this saves.
  const data = {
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
  };
  const round = await withRetry(() => prisma.scribblRound.create({ data, select: { id: true } }));
  logger.debug('Persisted Scribbl round', { roomId: room.roomId, roundId: round.id });
}

function logFailure(message: string, room: ScribblRoomState) {
  return (error: unknown) => logger.error(message, {
    code: room.code,
    error: error instanceof Error ? error.message : String(error),
  });
}

async function endRound(ns: Namespace, room: ScribblRoomState): Promise<void> {
  if (room.status !== 'ACTIVE' || !room.promptWord || !room.roundStartedAt) return;
  // Claim the round before the first await so a second trigger (timer and last
  // correct guess, or a disconnect) cannot end and persist it twice.
  const word = room.promptWord;
  const startedAt = room.roundStartedAt;
  room.promptWord = null;
  room.roundStartedAt = null;
  room.lastActivityAt = Date.now();
  clearRoomTimers(room);
  // Saved in the background so players never wait on the database.
  persistRound(room, word, startedAt).catch(logFailure('Failed to persist Scribbl round', room));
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
  room.currentDrawerId = pickNextDrawer(room.members, room.currentDrawerId)?.userId ?? null;
  room.nextRoundTimer = setTimeout(() => {
    room.nextRoundTimer = null;
    void startRound(ns, room);
  }, NEXT_ROUND_DELAY_MS);
  room.nextRoundTimer.unref?.();
}

async function finishGame(ns: Namespace, room: ScribblRoomState): Promise<void> {
  room.wordOptions = null;
  room.choiceEndsAt = null;
  try {
    await completeScribblGame(room);
  } catch (error) {
    logFailure('Failed to save finished Scribbl game', room)(error);
  }
  ns.to(roomChannel(room.code)).emit('game:end', { finalScores: publicScribblRoom(room).members });
  emitState(ns, room);
}

// Each turn opens with the drawer choosing a word. Guessing starts once they
// choose, or with a random option when the time to choose runs out.
async function startRound(ns: Namespace, room: ScribblRoomState): Promise<void> {
  if (room.status !== 'ACTIVE') return;
  let options: string[];
  try {
    options = await scribblWordOptions(room);
  } catch (error) {
    logFailure('Failed to load Scribbl words', room)(error);
    ns.to(roomChannel(room.code)).emit('game:error', { error: 'WORDS_UNAVAILABLE' });
    await finishGame(ns, room);
    return;
  }
  // Players may have left while the words were loading.
  if (room.status !== 'ACTIVE') return;
  if (!hasEnoughPlayers(room.members)) {
    await finishGame(ns, room);
    return;
  }
  if (!findDrawer(room)?.active) {
    room.currentDrawerId = pickNextDrawer(room.members, room.currentDrawerId)?.userId ?? null;
  }
  clearRoomTimers(room);
  room.lastActivityAt = Date.now();
  room.wordOptions = options;
  room.choiceEndsAt = Date.now() + WORD_CHOICE_SECONDS * 1000;
  room.solvedThisRound = new Set<string>();
  room.guessesThisRound = [];
  room.strokeLog = [];
  for (const socket of socketsInRoom(ns, room)) sendTurnState(socket, room);
  emitState(ns, room);
  room.choiceTimer = setTimeout(() => {
    beginDrawing(ns, room, options[Math.floor(Math.random() * options.length)]);
  }, WORD_CHOICE_SECONDS * 1000);
  room.choiceTimer.unref?.();
}

function beginDrawing(ns: Namespace, room: ScribblRoomState, word: string): void {
  if (room.status !== 'ACTIVE' || !room.wordOptions) return;
  clearRoomTimers(room);
  room.wordOptions = null;
  room.choiceEndsAt = null;
  room.promptWord = word;
  room.usedWords.add(word);
  room.roundStartedAt = Date.now();
  room.lastActivityAt = Date.now();
  for (const socket of socketsInRoom(ns, room)) sendTurnState(socket, room);
  room.roundTimer = setTimeout(() => {
    void endRound(ns, room);
  }, room.roundDurationSeconds * 1000);
  room.roundTimer.unref?.();
}

// Tells one player where the turn stands. Only the drawer is sent the words.
// Times are sent as time left, because player clocks do not match the server's.
function sendTurnState(socket: GameSocket, room: ScribblRoomState, resumed = false): void {
  const drawer = findDrawer(room);
  if (room.status !== 'ACTIVE' || !drawer) return;
  const userId = socket.data.authUser?.id;
  const isDrawer = drawer.userId === userId;
  if (room.wordOptions && room.choiceEndsAt) {
    socket.emit('round:choosing', {
      drawerName: drawer.name,
      words: isDrawer ? room.wordOptions : null,
      remainingMs: Math.max(0, room.choiceEndsAt - Date.now()),
      resumed,
    });
    return;
  }
  if (!room.promptWord || !room.roundStartedAt) return;
  const remainingMs = Math.max(0, room.roundStartedAt + room.roundDurationSeconds * 1000 - Date.now());
  if (isDrawer) {
    socket.emit('round:prompt', { word: room.promptWord, remainingMs, resumed });
  } else {
    socket.emit('round:start', {
      drawerId: drawer.userId,
      drawerName: drawer.name,
      wordMask: maskWord(room.promptWord),
      remainingMs,
      solved: userId ? room.solvedThisRound.has(userId) : false,
      resumed,
    });
  }
  if (resumed) socket.emit('canvas:snapshot', { strokes: room.strokeLog });
}

async function handlePlayerLeft(ns: Namespace, room: ScribblRoomState, userId: string): Promise<void> {
  const member = room.members.find((entry) => entry.userId === userId);
  if (!member || scribblRooms.get(room.code) !== room || isConnected(ns, room, userId)) return;
  member.active = false;
  if (room.status === 'LOBBY' && room.hostUserId === userId) {
    const nextHostId = pickHost(room.members, userId);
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
  if (room.status !== 'ACTIVE') return;
  if (room.wordOptions) {
    // Nobody is left to choose, or to play: move on without waiting for the timer.
    if (!findDrawer(room)?.active || !hasEnoughPlayers(room.members)) {
      clearRoomTimers(room);
      room.wordOptions = null;
      room.choiceEndsAt = null;
      await startRound(ns, room);
    }
    return;
  }
  if (shouldEndRound({ members: room.members, drawerId: room.currentDrawerId, solvedUserIds: room.solvedThisRound })) {
    await endRound(ns, room);
  }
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
        sendTurnState(gameSocket, room, true);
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
      withRetry(() => prisma.scribblRoom.update({
        where: { id: room.roomId },
        data: { status: 'ACTIVE', startedAt: new Date() },
        select: { id: true },
      })).catch(logFailure('Failed to save Scribbl game start', room));
      await startRound(ns, room);
    });

    socket.on('word:choose', async (payload: unknown) => {
      const room = gameSocket.data.roomCode ? await getScribblRoom(gameSocket.data.roomCode) : null;
      if (!room?.wordOptions || findDrawer(room)?.userId !== authUser.id) return;
      const parsed = wordChoiceSchema.safeParse(payload);
      if (!parsed.success || !room.wordOptions.includes(parsed.data.word)) return;
      beginDrawing(ns, room, parsed.data.word);
    });

    socket.on('canvas:stroke', async (payload: unknown) => {
      const room = gameSocket.data.roomCode ? await getScribblRoom(gameSocket.data.roomCode) : null;
      if (!room || room.status !== 'ACTIVE' || !room.promptWord) return;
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
      if (!room?.promptWord || findDrawer(room)?.userId !== authUser.id) return;
      socket.to(roomChannel(room.code)).emit('canvas:clear');
      room.strokeLog = [];
    });

    socket.on('canvas:undo', async (payload: unknown) => {
      const room = gameSocket.data.roomCode ? await getScribblRoom(gameSocket.data.roomCode) : null;
      if (!room?.promptWord || findDrawer(room)?.userId !== authUser.id) return;
      const parsed = undoSchema.safeParse(payload);
      if (!parsed.success) return;
      room.strokeLog = removeStroke(room.strokeLog, parsed.data.strokeId);
      socket.to(roomChannel(room.code)).emit('canvas:undo', parsed.data);
    });

    socket.on('guess:submit', async (payload: unknown, ack?: (response: unknown) => void) => {
      const room = gameSocket.data.roomCode ? await getScribblRoom(gameSocket.data.roomCode) : null;
      const parsed = guessSchema.safeParse(payload);
      if (!room || !parsed.success) {
        ack?.({ ok: false, error: room ? 'VALIDATION_ERROR' : 'ROOM_NOT_FOUND' });
        return;
      }
      room.lastActivityAt = Date.now();
      // With no word in play there is nothing to guess, so it is plain chat.
      if (!room.promptWord || !room.roundStartedAt) {
        ns.to(roomChannel(room.code)).emit('guess:message', { byName: authUser.name, guess: parsed.data.guess });
        ack?.({ ok: true, correct: false });
        return;
      }
      const drawer = findDrawer(room);
      if (!drawer || drawer.userId === authUser.id || room.solvedThisRound.has(authUser.id)) {
        ack?.({ ok: true, ignored: true });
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
        ack?.({ ok: true, correct: true, pointsAwarded });
        emitState(ns, room);
        if (shouldEndRound({ members: room.members, drawerId: drawer.userId, solvedUserIds: room.solvedThisRound })) {
          await endRound(ns, room);
        }
        return;
      }
      room.guessesThisRound.push({
        userId: authUser.id,
        guess: parsed.data.guess,
        correct: false,
        pointsAwarded: 0,
      });
      if (isCloseGuess(room.promptWord, parsed.data.guess)) {
        // Only the guesser sees the text, since it nearly gives the word away.
        socket.to(roomChannel(room.code)).emit('guess:close', { byName: authUser.name });
        socket.emit('guess:close', { byName: authUser.name, guess: parsed.data.guess });
      } else {
        ns.to(roomChannel(room.code)).emit('guess:message', { byName: authUser.name, guess: parsed.data.guess });
      }
      ack?.({ ok: true, correct: false });
    });

    socket.on('disconnect', async () => {
      const room = gameSocket.data.roomCode ? await getScribblRoom(gameSocket.data.roomCode) : null;
      if (!room) return;
      const timer = setTimeout(() => {
        handlePlayerLeft(ns, room, authUser.id).catch(logFailure('Failed to handle a Scribbl disconnect', room));
      }, DISCONNECT_GRACE_MS);
      timer.unref?.();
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
