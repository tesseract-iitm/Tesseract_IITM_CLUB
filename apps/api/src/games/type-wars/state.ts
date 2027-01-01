import { prisma, withRetry } from '../../lib/prisma.js';
import { RoomStore, type BaseRoomState } from '../lib/roomStore.js';
import { generateRoomCode } from '../lib/gameSchemas.js';
import { recordGameSessionsBatch } from '../lib/sessionRecorder.js';
import { logger } from '../../utils/logger.js';
import { scoreForRank } from './content.js';
import { normalizePassageText, raceTimeLimitMs, rankRacers } from './rules.js';

export const TYPE_WARS_GAME_ID = 'type-wars';
const MAX_PLAYERS = 6;

export interface TypeWarsParticipantView {
  userId: string;
  name: string;
  avatar: string | null;
  ready: boolean;
  charsTyped: number;
  active: boolean;
  finished: boolean;
  wpm: number;
  accuracy: number;
  rank: number | null;
  score: number;
}

type TypeWarsDifficulty = 'EASY' | 'MEDIUM' | 'HARD';

interface TypeWarsPassageState {
  id: string;
  text: string;
  wordCount: number;
  difficulty: TypeWarsDifficulty;
}

interface TypeWarsParticipantState extends TypeWarsParticipantView {
  lastProgressAt: number;
  finishedAt: number | null;
  durationSeconds: number | null;
  disconnectedAt: number;
}

export interface TypeWarsRoomState extends BaseRoomState {
  raceId: string;
  status: 'LOBBY' | 'COUNTDOWN' | 'RACING' | 'FINISHED' | 'ABORTED';
  passage: TypeWarsPassageState;
  participants: Map<string, TypeWarsParticipantState>;
  startedAt: number | null;
  finishTimer: ReturnType<typeof setTimeout> | null;
  sessionsRecorded: boolean;
  finalizingPromise?: Promise<void>;
}

export const typeWarsRooms = new RoomStore<TypeWarsRoomState>({
  gameId: TYPE_WARS_GAME_ID,
  maxPlayersPerRoom: MAX_PLAYERS,
  onEvict: (room) => {
    if (room.finishTimer) {
      clearTimeout(room.finishTimer);
      room.finishTimer = null;
    }
  },
  isInUse: (room) => Array.from(room.participants.values()).some((participant) => participant.active),
});

function newParticipant(user: { id: string; name: string; avatar?: string | null }): TypeWarsParticipantState {
  return {
    userId: user.id,
    name: user.name,
    avatar: user.avatar ?? null,
    ready: false,
    charsTyped: 0,
    // Becomes active when their socket joins the room.
    active: false,
    finished: false,
    wpm: 0,
    accuracy: 0,
    rank: null,
    score: 0,
    lastProgressAt: 0,
    finishedAt: null,
    durationSeconds: null,
    disconnectedAt: 0,
  };
}

function resetParticipant(participant: TypeWarsParticipantState): void {
  participant.charsTyped = 0;
  participant.finished = false;
  participant.finishedAt = null;
  participant.wpm = 0;
  participant.accuracy = 0;
  participant.rank = null;
  participant.score = 0;
  participant.lastProgressAt = 0;
  participant.durationSeconds = null;
}

function participantView(participant: TypeWarsParticipantState): TypeWarsParticipantView {
  return {
    userId: participant.userId,
    name: participant.name,
    avatar: participant.avatar,
    ready: participant.ready,
    charsTyped: participant.charsTyped,
    active: participant.active,
    finished: participant.finished,
    wpm: participant.wpm,
    accuracy: participant.accuracy,
    rank: participant.rank,
    score: participant.score,
  };
}

export function serializeTypeWarsRoom(room: TypeWarsRoomState) {
  const racing = room.status === 'RACING' || room.status === 'FINISHED';
  return {
    code: room.code,
    status: room.status,
    hostUserId: room.hostUserId,
    startedAt: room.startedAt,
    // Lets clients time the race without trusting their own clock against ours.
    elapsedMs: room.status === 'RACING' && room.startedAt ? Date.now() - room.startedAt : null,
    timeLimitSeconds: Math.round(raceTimeLimitMs(room.passage.text.length) / 1000),
    passage: racing
      ? { id: room.passage.id, text: room.passage.text, wordCount: room.passage.wordCount }
      : { id: room.passage.id, wordCount: room.passage.wordCount },
    participants: Array.from(room.participants.values()).map(participantView),
  };
}

async function createUniqueCode(): Promise<string> {
  for (let attempt = 0; attempt < 20; attempt += 1) {
    const code = generateRoomCode();
    const existing = await withRetry(() => prisma.typeWarsRace.findUnique({
      where: { code },
      select: { id: true },
    }));
    if (!existing && !typeWarsRooms.has(code)) return code;
  }
  throw new Error('ROOM_CODE_COLLISION');
}

async function pickPassage(
  difficulty?: TypeWarsDifficulty,
  excludeId?: string,
): Promise<TypeWarsPassageState | null> {
  const candidates = await withRetry(() => prisma.typeWarsPassage.findMany({
    where: { active: true, ...(difficulty ? { difficulty } : {}) },
    select: { id: true },
  }));
  const fresh = candidates.filter((candidate) => candidate.id !== excludeId);
  const pool = fresh.length > 0 ? fresh : candidates;
  if (pool.length === 0) return null;

  const { id } = pool[Math.floor(Math.random() * pool.length)];
  const passage = await withRetry(() => prisma.typeWarsPassage.findUnique({
    where: { id },
    select: { id: true, text: true, wordCount: true, difficulty: true },
  }));
  return passage && { ...passage, text: normalizePassageText(passage.text) };
}

export async function createTypeWarsRoom(input: {
  host: { id: string; name: string; avatar?: string | null };
  difficulty?: TypeWarsDifficulty;
}) {
  const passage = await pickPassage(input.difficulty);
  if (!passage) throw new Error('NO_PASSAGES');

  const code = await createUniqueCode();
  const race = await withRetry(() => prisma.typeWarsRace.create({
    data: {
      code,
      hostId: input.host.id,
      passageId: passage.id,
      participants: {
        create: { userId: input.host.id },
      },
    },
    select: { id: true, code: true, createdAt: true },
  }));

  const room: TypeWarsRoomState = {
    code: race.code,
    gameId: TYPE_WARS_GAME_ID,
    hostUserId: input.host.id,
    createdAt: race.createdAt.getTime(),
    lastActivityAt: Date.now(),
    raceId: race.id,
    status: 'LOBBY',
    passage,
    startedAt: null,
    finishTimer: null,
    sessionsRecorded: false,
    participants: new Map([[input.host.id, newParticipant(input.host)]]),
  };

  typeWarsRooms.set(race.code, room);
  return room;
}

export async function getOrLoadTypeWarsRoom(code: string): Promise<TypeWarsRoomState | null> {
  const normalizedCode = code.toUpperCase();
  const existing = typeWarsRooms.get(normalizedCode);
  if (existing) return existing;

  const race = await withRetry(() => prisma.typeWarsRace.findUnique({
    where: { code: normalizedCode },
    include: {
      passage: { select: { id: true, text: true, wordCount: true, difficulty: true } },
      participants: {
        include: {
          user: { select: { id: true, name: true, avatar: true } },
        },
      },
    },
  }));

  if (!race) return null;

  // Another request may have loaded the room while we waited on the DB.
  const loadedMeanwhile = typeWarsRooms.get(normalizedCode);
  if (loadedMeanwhile) return loadedMeanwhile;

  // A race that was running when the process stopped has lost its timer and
  // progress, so it goes back to the lobby to be started again.
  const interrupted = race.status === 'COUNTDOWN' || race.status === 'RACING';
  const raceFinished = race.status === 'FINISHED';
  const passage = { ...race.passage, text: normalizePassageText(race.passage.text) };

  const room: TypeWarsRoomState = {
    code: race.code,
    gameId: TYPE_WARS_GAME_ID,
    hostUserId: race.hostId,
    createdAt: race.createdAt.getTime(),
    lastActivityAt: Date.now(),
    raceId: race.id,
    status: interrupted ? 'LOBBY' : race.status,
    passage,
    startedAt: raceFinished ? race.startedAt?.getTime() ?? null : null,
    finishTimer: null,
    sessionsRecorded: raceFinished,
    participants: new Map(race.participants.map((entry) => {
      const participant = newParticipant(entry.user);
      if (raceFinished && entry.finishedAt) {
        participant.charsTyped = passage.text.length;
        participant.finished = true;
        participant.finishedAt = entry.finishedAt.getTime();
        participant.wpm = entry.wpm;
        participant.accuracy = entry.accuracy;
        participant.rank = entry.rank;
        participant.score = scoreForRank(entry.wpm, entry.rank);
      }
      return [entry.userId, participant];
    })),
  };

  typeWarsRooms.set(race.code, room);
  return room;
}

export async function joinTypeWarsRoom(input: {
  code: string;
  user: { id: string; name: string; avatar?: string | null };
}): Promise<TypeWarsRoomState> {
  const room = await getOrLoadTypeWarsRoom(input.code);
  if (!room) throw new Error('ROOM_NOT_FOUND');
  if (room.status === 'ABORTED') throw new Error('ROOM_CLOSED');

  // Existing racers may come back at any point, e.g. after a refresh mid-race.
  if (!room.participants.has(input.user.id)) {
    if (room.status !== 'LOBBY') throw new Error('ROOM_ALREADY_STARTED');
    if (room.participants.size >= MAX_PLAYERS) {
      const absent = Array.from(room.participants.values()).find((p) => !p.active && p.disconnectedAt > 0);
      if (!absent) throw new Error('ROOM_FULL');
      await removeTypeWarsParticipants(room, [absent.userId]);
      return joinTypeWarsRoom(input);
    }
    // Take the seat before waiting on the DB so simultaneous joins cannot
    // overfill the room or insert the same racer twice.
    room.participants.set(input.user.id, newParticipant(input.user));
    try {
      await withRetry(() => prisma.typeWarsParticipant.upsert({
        where: { raceId_userId: { raceId: room.raceId, userId: input.user.id } },
        create: { raceId: room.raceId, userId: input.user.id },
        update: {},
        select: { id: true },
      }));
    } catch (error) {
      room.participants.delete(input.user.id);
      throw error;
    }
  }

  typeWarsRooms.touch(room.code);
  return room;
}

export async function removeTypeWarsParticipants(room: TypeWarsRoomState, userIds: string[]): Promise<void> {
  if (userIds.length === 0) return;
  for (const userId of userIds) room.participants.delete(userId);
  await withRetry(() => prisma.typeWarsParticipant.deleteMany({
    where: { raceId: room.raceId, userId: { in: userIds } },
  }));
}

export function finalizeTypeWarsRoom(room: TypeWarsRoomState): Promise<void> {
  if (room.finalizingPromise) return room.finalizingPromise;
  if (room.status === 'FINISHED') return Promise.resolve();
  room.finalizingPromise = doFinalizeTypeWarsRoom(room);
  return room.finalizingPromise;
}

async function doFinalizeTypeWarsRoom(room: TypeWarsRoomState): Promise<void> {
  room.status = 'FINISHED';
  room.lastActivityAt = Date.now();
  if (room.finishTimer) {
    clearTimeout(room.finishTimer);
    room.finishTimer = null;
  }

  const participants = Array.from(room.participants.values());
  const ranks = rankRacers(participants);
  for (const participant of participants) {
    participant.rank = ranks.get(participant.userId) ?? null;
    participant.score = scoreForRank(participant.wpm, participant.rank);
  }

  try {
    await withRetry(() => prisma.$transaction([
      prisma.typeWarsRace.update({
        where: { id: room.raceId },
        data: { status: 'FINISHED', endedAt: new Date() },
      }),
      ...participants.map((participant) => prisma.typeWarsParticipant.updateMany({
        where: { raceId: room.raceId, userId: participant.userId },
        data: {
          wpm: participant.wpm,
          accuracy: participant.accuracy,
          rank: participant.rank,
          finishedAt: participant.finishedAt ? new Date(participant.finishedAt) : null,
        },
      })),
    ]));
  } catch (error) {
    // Racers still get their results and leaderboard entry below.
    logger.error('Failed to save Type Wars race results', {
      code: room.code,
      error: error instanceof Error ? error.message : String(error),
    });
  }

  if (!room.sessionsRecorded) {
    room.sessionsRecorded = true;
    // Only completed runs count towards the leaderboard.
    await recordGameSessionsBatch(participants
      .filter((participant) => participant.finished)
      .map((participant) => ({
        gameId: TYPE_WARS_GAME_ID,
        userId: participant.userId,
        score: participant.score,
        durationSeconds: participant.durationSeconds,
      })));
  }
}

export function beginTypeWarsRace(room: TypeWarsRoomState): void {
  room.status = 'RACING';
  room.startedAt = Date.now();
  room.lastActivityAt = room.startedAt;
  for (const participant of room.participants.values()) resetParticipant(participant);
}

/** Puts a finished room back in the lobby with a new passage. Returns false if it is not finished. */
export async function resetTypeWarsRoom(
  room: TypeWarsRoomState,
  difficulty?: TypeWarsDifficulty,
): Promise<boolean> {
  // Results must be saved before the scores they are built from are cleared.
  await room.finalizingPromise;
  const nextPassage = await pickPassage(difficulty ?? room.passage.difficulty, room.passage.id);
  if (room.status !== 'FINISHED') return false;

  if (nextPassage) room.passage = nextPassage;
  room.status = 'LOBBY';
  room.startedAt = null;
  room.sessionsRecorded = false;
  room.finalizingPromise = undefined;
  room.lastActivityAt = Date.now();
  for (const participant of room.participants.values()) {
    participant.ready = false;
    resetParticipant(participant);
  }

  const gone = Array.from(room.participants.values()).filter((p) => !p.active).map((p) => p.userId);
  await removeTypeWarsParticipants(room, gone);
  await withRetry(() => prisma.typeWarsRace.update({
    where: { id: room.raceId },
    data: {
      status: 'LOBBY',
      passageId: room.passage.id,
      startedAt: null,
      endedAt: null,
    },
    select: { id: true },
  }));
  return true;
}
