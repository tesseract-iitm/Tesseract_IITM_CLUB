import type { Namespace } from 'socket.io';
import { z } from 'zod';
import { prisma, withRetry } from '../../lib/prisma.js';
import { logger } from '../../utils/logger.js';
import { roomCodeSchema } from '../lib/gameSchemas.js';
import { registerGameNamespace, type GameSocket } from '../lib/socketNamespace.js';
import {
  FINISH_GRACE_MS,
  MAX_LAPS,
  MAX_PLAYERS,
  MAX_RACE_TIME_MS,
  MIN_LAPS,
  SERVER_TICK_MS,
  stepRaceWorld,
} from './simulation.js';
import {
  buildRaceWorldForRoom,
  clearRoomTimers,
  createSmashKartRoom,
  finalizeSmashKartRoom,
  getOrLoadSmashKartRoom,
  joinSmashKartRoom,
  leaveSmashKartRoom,
  migrateHostIfNeeded,
  serializeRaceSnapshot,
  serializeSmashKartRoom,
  SMASH_KART_GAME_ID,
  smashKartRooms,
  updateSmashKartRoomConfig,
  type SmashKartRoomState,
} from './state.js';

const configSchema = z.object({
  fillBots: z.boolean().optional(),
  isPublic: z.boolean().optional(),
  laps: z.number().int().min(MIN_LAPS).max(MAX_LAPS).optional(),
  maxPlayers: z.number().int().min(2).max(MAX_PLAYERS).optional(),
});

const inputSchema = z.object({
  seq: z.number().int().min(0).max(1_000_000_000),
  throttle: z.number().min(-1).max(1),
  steer: z.number().min(-1).max(1),
  useItem: z.boolean(),
});

function roomChannel(code: string): string {
  return `smash-kart:${code}`;
}

function emitState(ns: Namespace, room: SmashKartRoomState): void {
  ns.to(roomChannel(room.code)).emit('room:state', serializeSmashKartRoom(room));
}

async function finishAndBroadcast(ns: Namespace, room: SmashKartRoomState): Promise<void> {
  await finalizeSmashKartRoom(room);
  ns.to(roomChannel(room.code)).emit('race:results', {
    standings: room.standings,
  });
  emitState(ns, room);
}

async function startRace(ns: Namespace, room: SmashKartRoomState): Promise<void> {
  if (room.status !== 'LOBBY') return;
  clearRoomTimers(room);
  room.status = 'COUNTDOWN';
  smashKartRooms.touch(room.code);

  await withRetry(() => prisma.smashKartRace.update({
    where: { id: room.raceId },
    data: { status: 'COUNTDOWN' },
    select: { id: true },
  }));

  emitState(ns, room);
  ns.to(roomChannel(room.code)).emit('race:countdown', { value: 3 });

  const t2 = setTimeout(() => {
    if (room.status !== 'COUNTDOWN') return;
    ns.to(roomChannel(room.code)).emit('race:countdown', { value: 2 });
  }, 1000);
  const t1 = setTimeout(() => {
    if (room.status !== 'COUNTDOWN') return;
    ns.to(roomChannel(room.code)).emit('race:countdown', { value: 1 });
  }, 2000);
  const tGo = setTimeout(() => {
    if (room.status !== 'COUNTDOWN') return;
    room.status = 'RACING';
    room.startedAt = Date.now();
    const world = buildRaceWorldForRoom(room);
    smashKartRooms.touch(room.code);

    void withRetry(() => prisma.smashKartRace.update({
      where: { id: room.raceId },
      data: { status: 'RACING', startedAt: new Date(room.startedAt ?? Date.now()) },
      select: { id: true },
    }));

    const initialSnapshot = serializeRaceSnapshot(world);
    ns.to(roomChannel(room.code)).emit('race:start', {
      startedAt: room.startedAt,
      laps: room.laps,
      snapshot: initialSnapshot,
    });
    emitState(ns, room);

    let lastStepAt = Date.now();
    room.tickInterval = setInterval(() => {
      if (room.status !== 'RACING' || !room.world) return;
      const now = Date.now();
      const dtSeconds = Math.min(0.1, Math.max(0.01, (now - lastStepAt) / 1000));
      lastStepAt = now;

      const events = stepRaceWorld(room.world, dtSeconds);
      ns.to(roomChannel(room.code)).emit('race:snapshot', serializeRaceSnapshot(room.world));
      if (events.length > 0) {
        ns.to(roomChannel(room.code)).emit('race:event', { events });
      }

      const humanKarts = room.world.karts.filter((k) => !k.isBot);
      const anyActiveHuman = humanKarts.some((k) => k.active);
      const allActiveHumansFinished =
        humanKarts.length > 0 &&
        humanKarts.every((k) => !k.active || k.finishedAtMs !== null);
      const anyHumanFinished = humanKarts.some((k) => k.finishedAtMs !== null);

      if (!anyActiveHuman || allActiveHumansFinished || room.world.elapsedMs >= MAX_RACE_TIME_MS) {
        void finishAndBroadcast(ns, room);
        return;
      }

      if (anyHumanFinished && !room.graceTimer) {
        room.graceTimer = setTimeout(() => {
          void finishAndBroadcast(ns, room);
        }, FINISH_GRACE_MS);
        room.graceTimer.unref?.();
      }
    }, SERVER_TICK_MS);
    room.tickInterval.unref?.();
  }, 3000);

  t2.unref?.();
  t1.unref?.();
  tGo.unref?.();
  room.countdownTimers = [t2, t1, tGo];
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

        const room = await joinSmashKartRoom({
          code: parsed.data.code.toUpperCase(),
          user: { id: authUser.id, name: authUser.name },
        });

        gameSocket.data.roomCode = room.code;
        await socket.join(roomChannel(room.code));
        emitState(ns, room);

        ack?.({
          ok: true,
          room: serializeSmashKartRoom(room),
          snapshot: room.world ? serializeRaceSnapshot(room.world) : null,
        });
      } catch (error) {
        ack?.({ ok: false, error: error instanceof Error ? error.message : 'ROOM_JOIN_FAILED' });
      }
    });

    socket.on('room:ready', async (payload: unknown) => {
      const room = gameSocket.data.roomCode
        ? await getOrLoadSmashKartRoom(gameSocket.data.roomCode)
        : null;
      const participant = room?.participants.get(authUser.id);
      if (!room || !participant || room.status !== 'LOBBY') return;

      const parsed = z.object({ ready: z.boolean() }).safeParse(payload);
      participant.ready = parsed.success ? parsed.data.ready : !participant.ready;
      smashKartRooms.touch(room.code);
      emitState(ns, room);
    });

    socket.on('room:config', async (payload: unknown, ack?: (response: unknown) => void) => {
      const room = gameSocket.data.roomCode
        ? await getOrLoadSmashKartRoom(gameSocket.data.roomCode)
        : null;
      if (!room || room.hostUserId !== authUser.id) {
        ack?.({ ok: false, error: 'NOT_HOST' });
        return;
      }
      if (room.status !== 'LOBBY') {
        ack?.({ ok: false, error: 'ROOM_ALREADY_STARTED' });
        return;
      }
      const parsed = configSchema.safeParse(payload);
      if (!parsed.success) {
        ack?.({ ok: false, error: 'VALIDATION_ERROR' });
        return;
      }
      await updateSmashKartRoomConfig(room, parsed.data);
      emitState(ns, room);
      ack?.({ ok: true, room: serializeSmashKartRoom(room) });
    });

    socket.on('room:start', async (_payload: unknown, ack?: (response: unknown) => void) => {
      const room = gameSocket.data.roomCode
        ? await getOrLoadSmashKartRoom(gameSocket.data.roomCode)
        : null;
      if (!room || room.hostUserId !== authUser.id) {
        ack?.({ ok: false, error: 'NOT_HOST' });
        return;
      }
      if (room.status !== 'LOBBY') {
        ack?.({ ok: false, error: 'ROOM_ALREADY_STARTED' });
        return;
      }
      const activeHumans = Array.from(room.participants.values()).filter((p) => p.active);
      if (!room.fillBots && activeHumans.length < 2) {
        ack?.({
          ok: false,
          error: 'NEED_MORE_PLAYERS',
          minPlayers: 2,
          currentPlayers: activeHumans.length,
        });
        return;
      }
      if (activeHumans.length < 1) {
        ack?.({ ok: false, error: 'NO_ACTIVE_PLAYERS' });
        return;
      }

      ack?.({ ok: true });
      await startRace(ns, room);
    });

    socket.on('room:rematch', async (_payload: unknown, ack?: (response: unknown) => void) => {
      const room = gameSocket.data.roomCode
        ? await getOrLoadSmashKartRoom(gameSocket.data.roomCode)
        : null;
      if (!room || room.hostUserId !== authUser.id) {
        ack?.({ ok: false, error: 'NOT_HOST' });
        return;
      }
      if (room.status !== 'FINISHED') {
        ack?.({ ok: false, error: 'RACE_NOT_FINISHED' });
        return;
      }

      if (room.rematchCode) {
        ack?.({ ok: true, code: room.rematchCode });
        return;
      }

      try {
        const host = room.participants.get(authUser.id);
        const nextRoom = await createSmashKartRoom({
          host: {
            id: authUser.id,
            name: host?.name ?? authUser.name,
            avatar: host?.avatar ?? null,
          },
          maxPlayers: room.maxPlayers,
          laps: room.laps,
          fillBots: room.fillBots,
          isPublic: room.isPublic,
        });
        room.rematchCode = nextRoom.code;
        ack?.({ ok: true, code: nextRoom.code });
        ns.to(roomChannel(room.code)).emit('room:rematch', { code: nextRoom.code });
      } catch (error) {
        logger.error('Failed to create Smash Kart rematch room', {
          code: room.code,
          error: error instanceof Error ? error.message : String(error),
        });
        ack?.({ ok: false, error: 'REMATCH_FAILED' });
      }
    });

    socket.on('room:leave', async (_payload: unknown, ack?: (response: unknown) => void) => {
      const code = gameSocket.data.roomCode;
      if (!code) {
        ack?.({ ok: true });
        return;
      }
      const room = await getOrLoadSmashKartRoom(code);
      gameSocket.data.roomCode = undefined;
      await socket.leave(roomChannel(code));
      if (!room) {
        ack?.({ ok: true });
        return;
      }

      const result = await leaveSmashKartRoom(room, authUser.id);
      if (result === 'ABORTED') {
        ns.to(roomChannel(code)).emit('room:aborted');
      } else {
        emitState(ns, room);
      }
      ack?.({ ok: true });
    });

    socket.on('player:input', (payload: unknown) => {
      const code = gameSocket.data.roomCode;
      if (!code) return;
      const room = smashKartRooms.get(code);
      if (!room || room.status !== 'RACING' || !room.world) return;

      const parsed = inputSchema.safeParse(payload);
      if (!parsed.success) return;

      const kart = room.world.karts.find((k) => k.userId === authUser.id);
      if (!kart || kart.finishedAtMs !== null) return;

      if (parsed.data.seq < kart.input.seq) return;
      kart.input.seq = parsed.data.seq;
      kart.input.throttle = Math.max(-0.6, Math.min(1, parsed.data.throttle));
      kart.input.steer = Math.max(-1, Math.min(1, parsed.data.steer));
      if (parsed.data.useItem) {
        kart.input.useItem = true;
      }
      smashKartRooms.touch(room.code);
    });

    socket.on('disconnect', async () => {
      const code = gameSocket.data.roomCode;
      if (!code) return;
      const room = await getOrLoadSmashKartRoom(code);
      if (!room) return;

      const participant = room.participants.get(authUser.id);
      if (participant) {
        participant.active = false;
      }
      if (room.world) {
        const kart = room.world.karts.find((k) => k.userId === authUser.id);
        if (kart) kart.active = false;
      }

      if (room.status === 'LOBBY') {
        const anyActive = Array.from(room.participants.values()).some((p) => p.active);
        if (anyActive) {
          if (room.hostUserId === authUser.id) {
            // Brief grace window so a browser refresh doesn't unexpectedly reassign host
            const migrateTimer = setTimeout(() => {
              void migrateHostIfNeeded(room).then((migrated) => {
                if (migrated) emitState(ns, room);
              });
            }, 6000);
            migrateTimer.unref?.();
          }
        } else if (!room.emptyLobbyTimer) {
          room.emptyLobbyTimer = setTimeout(() => {
            const stillEmpty = !Array.from(room.participants.values()).some((p) => p.active);
            if (stillEmpty && room.status === 'LOBBY') {
              room.status = 'ABORTED';
              room.endedAt = Date.now();
              clearRoomTimers(room);
              void withRetry(() => prisma.smashKartRace.update({
                where: { id: room.raceId },
                data: { status: 'ABORTED', endedAt: new Date() },
                select: { id: true },
              }));
              smashKartRooms.delete(room.code);
            }
          }, 20_000);
          room.emptyLobbyTimer.unref?.();
        }
      }

      emitState(ns, room);
    });
  });
}

export function registerSmashKartSocket(): void {
  try {
    registerGameNamespace({ gameId: SMASH_KART_GAME_ID, register });
  } catch (error) {
    logger.error('Failed to register Smash Kart namespace', {
      error: error instanceof Error ? error.message : String(error),
    });
  }
}
