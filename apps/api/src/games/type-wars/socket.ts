import type { Namespace } from 'socket.io';
import { z } from 'zod';
import { prisma, withRetry } from '../../lib/prisma.js';
import { logger } from '../../utils/logger.js';
import { registerGameNamespace, type GameSocket } from '../lib/socketNamespace.js';
import { roomCodeSchema } from '../lib/gameSchemas.js';
import { computeTypingStats, typeWarsDifficultySchema } from './content.js';
import { DISCONNECT_GRACE_MS, isRaceOver, pickHost, raceTimeLimitMs } from './rules.js';
import {
  beginTypeWarsRace,
  finalizeTypeWarsRoom,
  getOrLoadTypeWarsRoom,
  joinTypeWarsRoom,
  removeTypeWarsParticipants,
  resetTypeWarsRoom,
  serializeTypeWarsRoom,
  typeWarsRooms,
  TYPE_WARS_GAME_ID,
  type TypeWarsRoomState,
} from './state.js';

const progressSchema = z.object({
  charsTyped: z.number().int().min(0).max(10000),
});

// durationMs is intentionally NOT in the client payload — it's derived server-side
// from room.startedAt so a tampered client can't game the WPM.
const finishSchema = z.object({
  charsTyped: z.number().int().min(0).max(10000),
  correctChars: z.number().int().min(0).max(10000),
});

const rematchSchema = z.object({
  difficulty: typeWarsDifficultySchema.optional(),
});

// Errors clients may see. Anything else is logged and reported generically.
const KNOWN_ERRORS = new Set([
  'ROOM_NOT_FOUND',
  'ROOM_FULL',
  'ROOM_ALREADY_STARTED',
  'ROOM_CLOSED',
]);

type Ack = (response: unknown) => void;

function roomChannel(code: string): string {
  return `type-wars:${code}`;
}

function emitState(ns: Namespace, room: TypeWarsRoomState): void {
  ns.to(roomChannel(room.code)).emit('room:state', serializeTypeWarsRoom(room));
}

function logFailure(message: string, room: TypeWarsRoomState) {
  return (error: unknown) => logger.error(message, {
    code: room.code,
    error: error instanceof Error ? error.message : String(error),
  });
}

/** Hands the room to a connected player if the host is gone. */
function ensureConnectedHost(ns: Namespace, room: TypeWarsRoomState): void {
  const hostUserId = pickHost(room.hostUserId, Array.from(room.participants.values()));
  if (hostUserId === room.hostUserId) return;
  room.hostUserId = hostUserId;
  ns.to(roomChannel(room.code)).emit('room:host_migrated', { newHostUserId: hostUserId });
  withRetry(() => prisma.typeWarsRace.update({
    where: { id: room.raceId },
    data: { hostId: hostUserId },
    select: { id: true },
  })).catch(logFailure('Failed to save new Type Wars host', room));
}

async function endRace(ns: Namespace, room: TypeWarsRoomState): Promise<void> {
  if (room.status !== 'RACING') return;
  await finalizeTypeWarsRoom(room);
  ensureConnectedHost(ns, room);
  ns.to(roomChannel(room.code)).emit('race:results', {
    participants: serializeTypeWarsRoom(room).participants,
  });
  emitState(ns, room);
}

async function endRaceIfOver(ns: Namespace, room: TypeWarsRoomState): Promise<void> {
  if (room.status === 'RACING' && isRaceOver(Array.from(room.participants.values()), Date.now())) {
    await endRace(ns, room);
  }
}

/** Ends the race later if the racers still missing have not come back by then. */
function checkRaceAfterGrace(ns: Namespace, room: TypeWarsRoomState): void {
  setTimeout(() => {
    endRaceIfOver(ns, room).catch(logFailure('Failed to end Type Wars race', room));
  }, DISCONNECT_GRACE_MS + 50).unref?.();
}

function startRace(ns: Namespace, room: TypeWarsRoomState): void {
  const channel = roomChannel(room.code);
  room.status = 'COUNTDOWN';
  emitState(ns, room);
  ns.to(channel).emit('race:countdown', { value: 3 });
  setTimeout(() => ns.to(channel).emit('race:countdown', { value: 2 }), 1000);
  setTimeout(() => ns.to(channel).emit('race:countdown', { value: 1 }), 2000);
  setTimeout(() => {
    beginTypeWarsRace(room);
    withRetry(() => prisma.typeWarsRace.update({
      where: { id: room.raceId },
      data: { status: 'RACING', startedAt: new Date(room.startedAt ?? Date.now()) },
      select: { id: true },
    })).catch(logFailure('Failed to save Type Wars race start', room));

    room.finishTimer = setTimeout(() => {
      endRace(ns, room).catch(logFailure('Failed to end Type Wars race', room));
    }, raceTimeLimitMs(room.passage.text.length));
    room.finishTimer.unref?.();
    // Covers racers who dropped out during the countdown.
    checkRaceAfterGrace(ns, room);

    emitState(ns, room);
    ns.to(channel).emit('race:start', { startedAt: room.startedAt });
  }, 3000);
}

function register(ns: Namespace): void {
  ns.on('connection', (socket) => {
    const gameSocket = socket as GameSocket;
    const authUser = gameSocket.data.authUser;
    if (!authUser) {
      socket.disconnect(true);
      return;
    }

    // Runs a handler so that bad input or a failed query can never become an
    // unhandled rejection, which would take the whole API process down.
    const handle = (event: string, handler: (payload: unknown, ack: Ack) => Promise<void>): void => {
      socket.on(event, (...args: unknown[]) => {
        const last = args[args.length - 1];
        const ack: Ack = typeof last === 'function' ? (last as Ack) : () => {};
        const payload = typeof args[0] === 'function' ? undefined : args[0];
        handler(payload, ack).catch((error: unknown) => {
          const message = error instanceof Error ? error.message : String(error);
          if (!KNOWN_ERRORS.has(message)) {
            logger.error('Type Wars socket event failed', { event, userId: authUser.id, error: message });
          }
          ack({ ok: false, error: KNOWN_ERRORS.has(message) ? message : 'SERVER_ERROR' });
        });
      });
    };

    const currentRoom = async (): Promise<TypeWarsRoomState | null> =>
      (gameSocket.data.roomCode ? getOrLoadTypeWarsRoom(gameSocket.data.roomCode) : null);

    /** Takes this socket out of its room. `left` is false when the connection merely dropped. */
    const detach = async (left: boolean): Promise<void> => {
      const code = gameSocket.data.roomCode;
      if (!code) return;
      gameSocket.data.roomCode = undefined;
      await socket.leave(roomChannel(code));

      const room = typeWarsRooms.get(code);
      const participant = room?.participants.get(authUser.id);
      if (!room || !participant) return;

      // The same player may still be here in another tab or a newer connection.
      const stillHere = Array.from(ns.sockets.values()).some((other) =>
        other.id !== socket.id
        && (other as GameSocket).data.authUser?.id === authUser.id
        && (other as GameSocket).data.roomCode === code);
      if (stillHere) return;

      participant.active = false;
      participant.disconnectedAt = left ? 0 : Date.now();
      typeWarsRooms.touch(code);

      if (left && room.status === 'LOBBY') {
        await removeTypeWarsParticipants(room, [authUser.id]);
        if (room.participants.size === 0) {
          room.status = 'ABORTED';
          await withRetry(() => prisma.typeWarsRace.update({
            where: { id: room.raceId },
            data: { status: 'ABORTED', endedAt: new Date() },
            select: { id: true },
          }));
          return;
        }
      }

      // Mid-race the host keeps the room, so a refresh does not cost them the role.
      if (room.status === 'LOBBY' || room.status === 'FINISHED') ensureConnectedHost(ns, room);
      emitState(ns, room);

      if (room.status === 'RACING') {
        if (left) await endRaceIfOver(ns, room);
        else checkRaceAfterGrace(ns, room);
      }
    };

    handle('room:join', async (payload, ack) => {
      const parsed = z.object({ code: roomCodeSchema }).safeParse(payload);
      if (!parsed.success) {
        ack({ ok: false, error: 'VALIDATION_ERROR' });
        return;
      }
      if (gameSocket.data.roomCode && gameSocket.data.roomCode !== parsed.data.code) await detach(true);

      const room = await joinTypeWarsRoom({
        code: parsed.data.code,
        user: { id: authUser.id, name: authUser.name },
      });
      // The connection may have closed while we waited on the DB.
      const participant = room.participants.get(authUser.id);
      if (!socket.connected || !participant) {
        ack({ ok: false, error: 'ROOM_NOT_FOUND' });
        return;
      }
      gameSocket.data.roomCode = room.code;
      participant.active = true;
      participant.disconnectedAt = 0;
      await socket.join(roomChannel(room.code));
      if (room.status === 'LOBBY' || room.status === 'FINISHED') ensureConnectedHost(ns, room);
      emitState(ns, room);
      ack({ ok: true, room: serializeTypeWarsRoom(room) });
    });

    handle('room:ready', async () => {
      const room = await currentRoom();
      const participant = room?.participants.get(authUser.id);
      if (!room || !participant || room.status !== 'LOBBY') return;
      participant.ready = !participant.ready;
      emitState(ns, room);
    });

    handle('room:start', async (_payload, ack) => {
      const room = await currentRoom();
      if (!room) {
        ack({ ok: false, error: 'ROOM_NOT_FOUND' });
        return;
      }
      if (room.hostUserId !== authUser.id) {
        ack({ ok: false, error: 'NOT_HOST' });
        return;
      }
      if (room.status !== 'LOBBY') {
        ack({ ok: false, error: 'ROOM_ALREADY_STARTED' });
        return;
      }
      startRace(ns, room);
      ack({ ok: true });
    });

    handle('room:rematch', async (payload, ack) => {
      const parsed = rematchSchema.safeParse(payload ?? {});
      if (!parsed.success) {
        ack({ ok: false, error: 'VALIDATION_ERROR' });
        return;
      }
      const room = await currentRoom();
      if (!room) {
        ack({ ok: false, error: 'ROOM_NOT_FOUND' });
        return;
      }
      if (room.hostUserId !== authUser.id) {
        ack({ ok: false, error: 'NOT_HOST' });
        return;
      }
      if (room.status !== 'FINISHED') {
        ack({ ok: false, error: 'RACE_NOT_FINISHED' });
        return;
      }
      // False means a second click already reset the room, which is just as good.
      if (await resetTypeWarsRoom(room, parsed.data.difficulty)) {
        ns.to(roomChannel(room.code)).emit('room:rematched');
        emitState(ns, room);
      }
      ack({ ok: true, room: serializeTypeWarsRoom(room) });
    });

    handle('room:leave', async (_payload, ack) => {
      await detach(true);
      ack({ ok: true });
    });

    handle('progress:update', async (payload) => {
      const room = await currentRoom();
      if (!room || room.status !== 'RACING') return;
      const participant = room.participants.get(authUser.id);
      if (!participant || participant.finished) return;
      const parsed = progressSchema.safeParse(payload);
      if (!parsed.success) return;
      const now = Date.now();
      if (now - participant.lastProgressAt < 200) return;
      participant.lastProgressAt = now;
      participant.charsTyped = Math.min(parsed.data.charsTyped, room.passage.text.length);
      ns.to(roomChannel(room.code)).emit('progress:tick', {
        userId: authUser.id,
        charsTyped: participant.charsTyped,
      });
    });

    handle('progress:finish', async (payload, ack) => {
      const room = await currentRoom();
      const participant = room?.participants.get(authUser.id);
      if (!room || !participant || room.status !== 'RACING' || participant.finished) {
        ack({ ok: true, ignored: true });
        return;
      }
      const parsed = finishSchema.safeParse(payload);
      if (!parsed.success) {
        ack({ ok: false, error: 'VALIDATION_ERROR' });
        return;
      }
      const now = Date.now();
      const charsTyped = Math.min(parsed.data.charsTyped, room.passage.text.length);
      const correctChars = Math.min(parsed.data.correctChars, charsTyped);
      const stats = computeTypingStats({
        charsTyped,
        correctChars,
        durationMs: Math.max(1, now - (room.startedAt ?? now)),
        userId: authUser.id,
      });
      participant.finished = true;
      participant.finishedAt = now;
      participant.charsTyped = charsTyped;
      participant.wpm = stats.wpm;
      participant.accuracy = stats.accuracy;
      participant.durationSeconds = stats.durationSeconds;
      ack({ ok: true });
      emitState(ns, room);
      await endRaceIfOver(ns, room);
    });

    handle('disconnect', () => detach(false));
  });
}

export function registerTypeWarsSocket(): void {
  try {
    registerGameNamespace({ gameId: TYPE_WARS_GAME_ID, register });
  } catch (error) {
    logger.error('Failed to register Type Wars namespace', {
      error: error instanceof Error ? error.message : String(error),
    });
  }
}
