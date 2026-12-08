import { prisma, withRetry } from '../../lib/prisma.js';
import { logger } from '../../utils/logger.js';
import { generateRoomCode } from '../lib/gameSchemas.js';
import { RoomStore, type BaseRoomState } from '../lib/roomStore.js';
import { recordGameSessionsBatch } from '../lib/sessionRecorder.js';
import {
  BOT_NAMES,
  computeKartScore,
  computeRanking,
  createRaceWorld,
  DEFAULT_LAPS,
  KART_PALETTE,
  MAX_LAPS,
  MAX_PLAYERS,
  MIN_GRID_WITH_BOTS,
  MIN_LAPS,
  type GridEntrant,
  type ItemType,
  type RaceWorld,
} from './simulation.js';

export const SMASH_KART_GAME_ID = 'smash-kart';

export type SmashKartStatus = 'LOBBY' | 'COUNTDOWN' | 'RACING' | 'FINISHED' | 'ABORTED';

export interface SmashKartParticipantState {
  userId: string;
  name: string;
  avatar: string | null;
  color: string;
  ready: boolean;
  active: boolean;
  rank: number | null;
  score: number;
  bestLapMs: number | null;
  finishTimeMs: number | null;
  finished: boolean;
}

export interface SmashKartStanding {
  id: string;
  userId: string | null;
  name: string;
  color: string;
  isBot: boolean;
  rank: number;
  score: number;
  lapsCompleted: number;
  bestLapMs: number | null;
  finishTimeMs: number | null;
  finished: boolean;
}

export interface SmashKartRoomState extends BaseRoomState {
  raceId: string;
  status: SmashKartStatus;
  maxPlayers: number;
  laps: number;
  fillBots: boolean;
  isPublic: boolean;
  startedAt: number | null;
  endedAt: number | null;
  participants: Map<string, SmashKartParticipantState>;
  world: RaceWorld | null;
  standings: SmashKartStanding[];
  countdownTimers: Array<ReturnType<typeof setTimeout>>;
  tickInterval: ReturnType<typeof setInterval> | null;
  graceTimer: ReturnType<typeof setTimeout> | null;
  emptyLobbyTimer: ReturnType<typeof setTimeout> | null;
  rematchCode: string | null;
  sessionsRecorded: boolean;
  finalizingPromise?: Promise<void>;
}

export function clearRoomTimers(room: SmashKartRoomState): void {
  for (const t of room.countdownTimers) clearTimeout(t);
  room.countdownTimers = [];
  if (room.tickInterval) {
    clearInterval(room.tickInterval);
    room.tickInterval = null;
  }
  if (room.graceTimer) {
    clearTimeout(room.graceTimer);
    room.graceTimer = null;
  }
  if (room.emptyLobbyTimer) {
    clearTimeout(room.emptyLobbyTimer);
    room.emptyLobbyTimer = null;
  }
}

export const smashKartRooms = new RoomStore<SmashKartRoomState>({
  gameId: SMASH_KART_GAME_ID,
  maxRooms: 50,
  maxPlayersPerRoom: MAX_PLAYERS,
  idleTtlMs: 15 * 60 * 1000,
  onEvict: async (room) => {
    clearRoomTimers(room);
    if (room.status === 'LOBBY' || room.status === 'COUNTDOWN' || room.status === 'RACING') {
      room.status = 'ABORTED';
      try {
        await withRetry(() => prisma.smashKartRace.update({
          where: { id: room.raceId },
          data: { status: 'ABORTED', endedAt: new Date() },
          select: { id: true },
        }));
      } catch (error) {
        logger.warn('Failed to mark evicted Smash Kart race aborted', {
          code: room.code,
          error: error instanceof Error ? error.message : String(error),
        });
      }
    }
  },
});

async function createUniqueCode(): Promise<string> {
  for (let attempt = 0; attempt < 20; attempt += 1) {
    const code = generateRoomCode();
    if (smashKartRooms.has(code)) continue;
    const existing = await withRetry(() => prisma.smashKartRace.findUnique({
      where: { code },
      select: { id: true },
    }));
    if (!existing) return code;
  }
  throw new Error('ROOM_CODE_COLLISION');
}

function pickNextColor(participants: Map<string, SmashKartParticipantState>): string {
  const used = new Set(Array.from(participants.values()).map((p) => p.color));
  for (const color of KART_PALETTE) {
    if (!used.has(color)) return color;
  }
  return KART_PALETTE[participants.size % KART_PALETTE.length]!;
}

export function serializeSmashKartRoom(room: SmashKartRoomState) {
  return {
    code: room.code,
    status: room.status,
    hostUserId: room.hostUserId,
    maxPlayers: room.maxPlayers,
    laps: room.laps,
    fillBots: room.fillBots,
    isPublic: room.isPublic,
    startedAt: room.startedAt,
    endedAt: room.endedAt,
    rematchCode: room.rematchCode,
    participants: Array.from(room.participants.values()).map((p) => ({
      userId: p.userId,
      name: p.name,
      avatar: p.avatar,
      color: p.color,
      ready: p.ready,
      active: p.active,
      rank: p.rank,
      score: p.score,
      bestLapMs: p.bestLapMs,
      finishTimeMs: p.finishTimeMs,
      finished: p.finished,
    })),
    standings: room.standings,
  };
}

export interface CompactKartSnapshot {
  id: string;
  userId: string | null;
  name: string;
  color: string;
  isBot: boolean;
  x: number;
  y: number;
  a: number;
  s: number;
  lap: number;
  cp: number;
  fin: number | null;
  bu: number;
  hu: number;
  item: ItemType | null;
  lp: boolean;
  seq: number;
}

export function serializeRaceSnapshot(world: RaceWorld) {
  return {
    t: Math.round(world.elapsedMs),
    tick: world.tick,
    karts: world.karts.map((k): CompactKartSnapshot => ({
      id: k.id,
      userId: k.userId,
      name: k.name,
      color: k.color,
      isBot: k.isBot,
      x: Math.round(k.pos.x * 10) / 10,
      y: Math.round(k.pos.y * 10) / 10,
      a: Math.round(k.angle * 1000) / 1000,
      s: Math.round(k.speed * 10) / 10,
      lap: k.lap,
      cp: k.nextCheckpoint,
      fin: k.finishedAtMs !== null ? Math.round(k.finishedAtMs) : null,
      bu: k.boostUntilMs > world.elapsedMs ? Math.round(k.boostUntilMs) : 0,
      hu: k.hitUntilMs > world.elapsedMs ? Math.round(k.hitUntilMs) : 0,
      item: k.heldItem,
      lp: k.lastPlaceBoost,
      seq: k.lastAckSeq,
    })),
    peels: world.peels.map((p) => ({
      id: p.id,
      x: Math.round(p.pos.x * 10) / 10,
      y: Math.round(p.pos.y * 10) / 10,
    })),
    items: world.items.map((item) => ({
      id: item.id,
      x: item.pos.x,
      y: item.pos.y,
      active: item.active,
    })),
  };
}

export async function createSmashKartRoom(input: {
  host: { id: string; name: string; avatar?: string | null };
  maxPlayers?: number;
  laps?: number;
  fillBots?: boolean;
  isPublic?: boolean;
}): Promise<SmashKartRoomState> {
  const maxPlayers = Math.max(2, Math.min(MAX_PLAYERS, input.maxPlayers ?? 8));
  const laps = Math.max(MIN_LAPS, Math.min(MAX_LAPS, input.laps ?? DEFAULT_LAPS));
  const fillBots = input.fillBots ?? true;
  const isPublic = input.isPublic ?? true;
  const hostColor = KART_PALETTE[0];
  const code = await createUniqueCode();

  const race = await withRetry(() => prisma.smashKartRace.create({
    data: {
      code,
      hostId: input.host.id,
      maxPlayers,
      laps,
      fillBots,
      isPublic,
      participants: {
        create: {
          userId: input.host.id,
          color: hostColor,
        },
      },
    },
    select: { id: true, code: true, createdAt: true },
  }));

  const room: SmashKartRoomState = {
    code: race.code,
    gameId: SMASH_KART_GAME_ID,
    hostUserId: input.host.id,
    createdAt: race.createdAt.getTime(),
    lastActivityAt: Date.now(),
    raceId: race.id,
    status: 'LOBBY',
    maxPlayers,
    laps,
    fillBots,
    isPublic,
    startedAt: null,
    endedAt: null,
    participants: new Map([
      [
        input.host.id,
        {
          userId: input.host.id,
          name: input.host.name,
          avatar: input.host.avatar ?? null,
          color: hostColor,
          ready: true,
          active: true,
          rank: null,
          score: 0,
          bestLapMs: null,
          finishTimeMs: null,
          finished: false,
        },
      ],
    ]),
    world: null,
    standings: [],
    countdownTimers: [],
    tickInterval: null,
    graceTimer: null,
    emptyLobbyTimer: null,
    rematchCode: null,
    sessionsRecorded: false,
  };

  smashKartRooms.set(race.code, room);
  return room;
}

export async function getOrLoadSmashKartRoom(code: string): Promise<SmashKartRoomState | null> {
  const normalized = code.toUpperCase();
  const cached = smashKartRooms.get(normalized);
  if (cached) return cached;

  const race = await withRetry(() => prisma.smashKartRace.findUnique({
    where: { code: normalized },
    include: {
      participants: {
        include: {
          user: { select: { id: true, name: true, avatar: true } },
        },
        orderBy: { rank: 'asc' },
      },
    },
  }));

  if (!race) return null;

  const participants = new Map<string, SmashKartParticipantState>(
    race.participants.map((entry) => [
      entry.userId,
      {
        userId: entry.userId,
        name: entry.user.name,
        avatar: entry.user.avatar,
        color: entry.color,
        ready: entry.userId === race.hostId,
        active: false,
        rank: entry.rank,
        score: entry.score,
        bestLapMs: entry.bestLapMs,
        finishTimeMs: entry.finishTimeMs,
        finished: Boolean(entry.finishedAt),
      },
    ]),
  );

  const standings: SmashKartStanding[] =
    race.status === 'FINISHED'
      ? race.participants
          .slice()
          .sort((a, b) => (a.rank ?? 999) - (b.rank ?? 999))
          .map((entry, idx) => ({
            id: entry.userId,
            userId: entry.userId,
            name: entry.user.name,
            color: entry.color,
            isBot: false,
            rank: entry.rank ?? idx + 1,
            score: entry.score,
            lapsCompleted: race.laps,
            bestLapMs: entry.bestLapMs,
            finishTimeMs: entry.finishTimeMs,
            finished: Boolean(entry.finishedAt),
          }))
      : [];

  const room: SmashKartRoomState = {
    code: race.code,
    gameId: SMASH_KART_GAME_ID,
    hostUserId: race.hostId,
    createdAt: race.createdAt.getTime(),
    lastActivityAt: Date.now(),
    raceId: race.id,
    status: race.status,
    maxPlayers: race.maxPlayers,
    laps: race.laps,
    fillBots: race.fillBots,
    isPublic: race.isPublic,
    startedAt: race.startedAt?.getTime() ?? null,
    endedAt: race.endedAt?.getTime() ?? null,
    participants,
    world: null,
    standings,
    countdownTimers: [],
    tickInterval: null,
    graceTimer: null,
    emptyLobbyTimer: null,
    rematchCode: null,
    sessionsRecorded: race.status === 'FINISHED',
  };

  smashKartRooms.set(race.code, room);
  return room;
}

export async function joinSmashKartRoom(input: {
  code: string;
  user: { id: string; name: string; avatar?: string | null };
}): Promise<SmashKartRoomState> {
  const room = await getOrLoadSmashKartRoom(input.code);
  if (!room) throw new Error('ROOM_NOT_FOUND');

  // Allow existing participants to reconnect even during COUNTDOWN/RACING/FINISHED
  if (room.participants.has(input.user.id)) {
    const existing = room.participants.get(input.user.id)!;
    existing.active = true;
    if (room.world) {
      const kart = room.world.karts.find((k) => k.userId === input.user.id);
      if (kart) kart.active = true;
    }
    if (room.emptyLobbyTimer) {
      clearTimeout(room.emptyLobbyTimer);
      room.emptyLobbyTimer = null;
    }
    smashKartRooms.touch(room.code);
    return room;
  }

  if (room.status !== 'LOBBY') throw new Error('ROOM_ALREADY_STARTED');
  if (room.participants.size >= room.maxPlayers) throw new Error('ROOM_FULL');

  const color = pickNextColor(room.participants);
  await withRetry(() => prisma.smashKartParticipant.create({
    data: {
      raceId: room.raceId,
      userId: input.user.id,
      color,
    },
    select: { id: true },
  }));

  room.participants.set(input.user.id, {
    userId: input.user.id,
    name: input.user.name,
    avatar: input.user.avatar ?? null,
    color,
    ready: false,
    active: true,
    rank: null,
    score: 0,
    bestLapMs: null,
    finishTimeMs: null,
    finished: false,
  });

  if (room.emptyLobbyTimer) {
    clearTimeout(room.emptyLobbyTimer);
    room.emptyLobbyTimer = null;
  }
  smashKartRooms.touch(room.code);
  return room;
}

export async function updateSmashKartRoomConfig(
  room: SmashKartRoomState,
  patch: {
    fillBots?: boolean;
    isPublic?: boolean;
    laps?: number;
    maxPlayers?: number;
  },
): Promise<void> {
  if (room.status !== 'LOBBY') throw new Error('ROOM_ALREADY_STARTED');

  if (patch.fillBots !== undefined) room.fillBots = patch.fillBots;
  if (patch.isPublic !== undefined) room.isPublic = patch.isPublic;
  if (patch.laps !== undefined) {
    room.laps = Math.max(MIN_LAPS, Math.min(MAX_LAPS, patch.laps));
  }
  if (patch.maxPlayers !== undefined) {
    const clamped = Math.max(2, Math.min(MAX_PLAYERS, patch.maxPlayers));
    room.maxPlayers = Math.max(room.participants.size, clamped);
  }

  await withRetry(() => prisma.smashKartRace.update({
    where: { id: room.raceId },
    data: {
      fillBots: room.fillBots,
      isPublic: room.isPublic,
      laps: room.laps,
      maxPlayers: room.maxPlayers,
    },
    select: { id: true },
  }));

  smashKartRooms.touch(room.code);
}

export async function migrateHostIfNeeded(room: SmashKartRoomState): Promise<boolean> {
  const host = room.participants.get(room.hostUserId);
  if (host && host.active) return false;

  const nextHost = Array.from(room.participants.values()).find((p) => p.active);
  if (!nextHost) return false;

  room.hostUserId = nextHost.userId;
  nextHost.ready = true;
  await withRetry(() => prisma.smashKartRace.update({
    where: { id: room.raceId },
    data: { hostId: nextHost.userId },
    select: { id: true },
  }));
  return true;
}

export async function leaveSmashKartRoom(room: SmashKartRoomState, userId: string): Promise<'REMOVED' | 'ABORTED'> {
  if (room.status === 'LOBBY') {
    room.participants.delete(userId);
    await withRetry(() => prisma.smashKartParticipant.deleteMany({
      where: { raceId: room.raceId, userId },
    }));

    if (room.participants.size === 0) {
      room.status = 'ABORTED';
      room.endedAt = Date.now();
      clearRoomTimers(room);
      await withRetry(() => prisma.smashKartRace.update({
        where: { id: room.raceId },
        data: { status: 'ABORTED', endedAt: new Date() },
        select: { id: true },
      }));
      smashKartRooms.delete(room.code);
      return 'ABORTED';
    }

    if (room.hostUserId === userId) {
      const next = Array.from(room.participants.values())[0]!;
      room.hostUserId = next.userId;
      next.ready = true;
      await withRetry(() => prisma.smashKartRace.update({
        where: { id: room.raceId },
        data: { hostId: next.userId },
        select: { id: true },
      }));
    }
    smashKartRooms.touch(room.code);
    return 'REMOVED';
  }

  const p = room.participants.get(userId);
  if (p) p.active = false;
  if (room.world) {
    const kart = room.world.karts.find((k) => k.userId === userId);
    if (kart) kart.active = false;
  }
  smashKartRooms.touch(room.code);
  return 'REMOVED';
}

export function buildRaceWorldForRoom(room: SmashKartRoomState): RaceWorld {
  const activeHumans = Array.from(room.participants.values()).filter((p) => p.active);
  const humanList = activeHumans.length > 0 ? activeHumans : Array.from(room.participants.values());

  const entrants: GridEntrant[] = humanList.map((p) => ({
    id: p.userId,
    userId: p.userId,
    name: p.name,
    color: p.color,
    isBot: false,
    active: p.active,
  }));

  if (room.fillBots) {
    const targetTotal = Math.max(
      entrants.length,
      Math.min(room.maxPlayers, MIN_GRID_WITH_BOTS),
    );
    const botsNeeded = Math.max(0, targetTotal - entrants.length);
    const usedColors = new Set(entrants.map((e) => e.color));
    const availableColors = KART_PALETTE.filter((c) => !usedColors.has(c));

    for (let i = 0; i < botsNeeded; i += 1) {
      const color = availableColors[i] ?? KART_PALETTE[(entrants.length + i) % KART_PALETTE.length]!;
      entrants.push({
        id: `bot-${i}`,
        userId: null,
        name: BOT_NAMES[i % BOT_NAMES.length]!,
        color,
        isBot: true,
        active: true,
      });
    }
  }

  const world = createRaceWorld(entrants, room.laps);
  room.world = world;
  return world;
}

export function finalizeSmashKartRoom(room: SmashKartRoomState): Promise<void> {
  if (room.status === 'FINISHED') return Promise.resolve();
  if (room.finalizingPromise) return room.finalizingPromise;
  room.finalizingPromise = doFinalizeSmashKartRoom(room);
  return room.finalizingPromise;
}

async function doFinalizeSmashKartRoom(room: SmashKartRoomState): Promise<void> {
  clearRoomTimers(room);
  room.status = 'FINISHED';
  room.endedAt = Date.now();
  room.lastActivityAt = Date.now();

  const world = room.world;
  if (!world) {
    await withRetry(() => prisma.smashKartRace.update({
      where: { id: room.raceId },
      data: { status: 'FINISHED', endedAt: new Date(room.endedAt ?? Date.now()) },
      select: { id: true },
    }));
    return;
  }

  const ranked = computeRanking(world.karts);
  const totalKarts = ranked.length;

  const standings: SmashKartStanding[] = ranked.map((kart, idx) => {
    const rank = idx + 1;
    const finished = kart.finishedAtMs !== null;
    const finishTimeMs = kart.finishedAtMs !== null ? Math.round(kart.finishedAtMs) : null;
    const score = computeKartScore({
      rank,
      totalKarts,
      lapsCompleted: kart.lap,
      finishTimeMs,
      finished,
    });

    if (kart.userId) {
      const participant = room.participants.get(kart.userId);
      if (participant) {
        participant.rank = rank;
        participant.score = score;
        participant.bestLapMs = kart.bestLapMs;
        participant.finishTimeMs = finishTimeMs;
        participant.finished = finished;
      }
    }

    return {
      id: kart.id,
      userId: kart.userId,
      name: kart.name,
      color: kart.color,
      isBot: kart.isBot,
      rank,
      score,
      lapsCompleted: kart.lap,
      bestLapMs: kart.bestLapMs,
      finishTimeMs,
      finished,
    };
  });

  room.standings = standings;

  const humanParticipants = Array.from(room.participants.values());

  await withRetry(() => prisma.$transaction([
    prisma.smashKartRace.update({
      where: { id: room.raceId },
      data: {
        status: 'FINISHED',
        endedAt: new Date(room.endedAt ?? Date.now()),
      },
    }),
    ...humanParticipants.map((p) => prisma.smashKartParticipant.update({
      where: {
        raceId_userId: { raceId: room.raceId, userId: p.userId },
      },
      data: {
        rank: p.rank,
        score: p.score,
        bestLapMs: p.bestLapMs,
        finishTimeMs: p.finishTimeMs,
        finishedAt: p.finished ? new Date() : null,
      },
    })),
  ]));

  if (!room.sessionsRecorded) {
    room.sessionsRecorded = true;
    await recordGameSessionsBatch(
      humanParticipants.map((p) => ({
        gameId: SMASH_KART_GAME_ID,
        userId: p.userId,
        score: p.score,
        durationSeconds: p.finishTimeMs !== null
          ? Math.max(1, Math.round(p.finishTimeMs / 1000))
          : Math.max(1, Math.round(world.elapsedMs / 1000)),
      })),
    );
  }
}

export async function listPublicSmashKartLobbies() {
  // Prefer live in-memory lobbies; merge/check DB for any freshly created ones.
  const openRooms = smashKartRooms
    .list()
    .filter((r) => r.status === 'LOBBY' && r.isPublic && r.participants.size < r.maxPlayers);

  return openRooms
    .sort((a, b) => b.createdAt - a.createdAt)
    .slice(0, 20)
    .map((room) => {
      const host = room.participants.get(room.hostUserId);
      return {
        code: room.code,
        hostName: host?.name ?? 'Host',
        playerCount: room.participants.size,
        maxPlayers: room.maxPlayers,
        laps: room.laps,
        fillBots: room.fillBots,
        createdAt: new Date(room.createdAt).toISOString(),
      };
    });
}
