import { prisma, withRetry } from '../../lib/prisma.js';
import { canJoinRoom } from './joinRules.js';
import type { LoggedStroke } from './strokeLog.js';
import { RoomStore, type BaseRoomState } from '../lib/roomStore.js';
import { generateRoomCode } from '../lib/gameSchemas.js';
import { drawerBonusByUser } from './scoring.js';
import { recordGameSessionsBatch } from '../lib/sessionRecorder.js';
import { STROKE_BUCKET_MAX } from './strokeBudget.js';
import { pickWordOptions } from './wordChoice.js';

export const SCRIBBL_GAME_ID = 'scribbl';

export interface ScribblMember {
  userId: string;
  name: string;
  avatar: string | null;
  score: number;
  active: boolean;
}

export interface ScribblGuessRecord {
  userId: string;
  guess: string;
  correct: boolean;
  pointsAwarded: number;
}

export interface ScribblRoomState extends BaseRoomState {
  roomId: string;
  status: 'LOBBY' | 'ACTIVE' | 'FINISHED' | 'ABORTED';
  roundCount: number;
  roundDurationSeconds: number;
  currentRound: number;
  drawerIndex: number;
  currentDrawerId: string | null;
  promptWord: string | null;
  // Set only while the drawer is choosing a word.
  wordOptions: string[] | null;
  choiceEndsAt: number | null;
  choiceTimer: ReturnType<typeof setTimeout> | null;
  usedWords: Set<string>;
  roundStartedAt: number | null;
  roundTimer: ReturnType<typeof setTimeout> | null;
  nextRoundTimer: ReturnType<typeof setTimeout> | null;
  strokeWindowStartedAt: number;
  strokeCount: number;
  strokeBudget: number;
  strokeBudgetUpdatedAt: number;
  solvedThisRound: Set<string>;
  guessesThisRound: ScribblGuessRecord[];
  strokeLog: LoggedStroke[];
  members: ScribblMember[];
  sessionsRecorded: boolean;
  finalizingPromise?: Promise<void>;
}

export function clearRoomTimers(room: ScribblRoomState): void {
  for (const key of ['choiceTimer', 'roundTimer', 'nextRoundTimer'] as const) {
    const timer = room[key];
    if (timer) clearTimeout(timer);
    room[key] = null;
  }
}

export const scribblRooms = new RoomStore<ScribblRoomState>({
  gameId: SCRIBBL_GAME_ID,
  maxPlayersPerRoom: 16,
  onEvict: async (room) => {
    clearRoomTimers(room);
    if (room.status === 'LOBBY' || room.status === 'ACTIVE') {
      try {
        await withRetry(() => prisma.scribblRoom.update({
          where: { id: room.roomId },
          data: { status: 'ABORTED', endedAt: new Date() },
          select: { id: true },
        }));
      } catch {
        // best effort
      }
    }
  },
});

async function createUniqueCode(): Promise<string> {
  for (let attempt = 0; attempt < 20; attempt += 1) {
    const code = generateRoomCode();
    const existing = await withRetry(() => prisma.scribblRoom.findUnique({
      where: { code },
      select: { id: true },
    }));
    if (!existing && !scribblRooms.has(code)) return code;
  }
  throw new Error('ROOM_CODE_COLLISION');
}

export function publicScribblRoom(room: ScribblRoomState) {
  const drawer = room.currentDrawerId
    ? room.members.find((m) => m.userId === room.currentDrawerId) ?? null
    : null;
  return {
    code: room.code,
    status: room.status,
    hostUserId: room.hostUserId,
    roundCount: room.roundCount,
    roundDurationSeconds: room.roundDurationSeconds,
    currentRound: room.currentRound,
    drawerId: drawer?.userId ?? null,
    drawerName: drawer?.name ?? null,
    members: room.members.map((member) => ({
      userId: member.userId,
      name: member.name,
      avatar: member.avatar,
      score: member.score,
      active: member.active,
    })),
  };
}

export async function createScribblRoom(input: {
  host: { id: string; name: string; avatar?: string | null };
  roundCount?: number;
  roundDurationSeconds?: number;
}): Promise<ScribblRoomState> {
  const code = await createUniqueCode();
  const roomRow = await withRetry(() => prisma.scribblRoom.create({
    data: {
      code,
      hostId: input.host.id,
      roundCount: input.roundCount ?? 3,
      roundDurationSeconds: input.roundDurationSeconds ?? 80,
    },
    select: { id: true, createdAt: true, roundCount: true, roundDurationSeconds: true },
  }));
  const room: ScribblRoomState = {
    code,
    gameId: SCRIBBL_GAME_ID,
    hostUserId: input.host.id,
    createdAt: roomRow.createdAt.getTime(),
    lastActivityAt: Date.now(),
    roomId: roomRow.id,
    status: 'LOBBY',
    roundCount: roomRow.roundCount,
    roundDurationSeconds: roomRow.roundDurationSeconds,
    currentRound: 0,
    drawerIndex: 0,
    currentDrawerId: null,
    promptWord: null,
    wordOptions: null,
    choiceEndsAt: null,
    choiceTimer: null,
    usedWords: new Set<string>(),
    roundStartedAt: null,
    roundTimer: null,
    nextRoundTimer: null,
    strokeWindowStartedAt: 0,
    strokeCount: 0,
    strokeBudget: STROKE_BUCKET_MAX,
    strokeBudgetUpdatedAt: Date.now(),
    solvedThisRound: new Set<string>(),
    guessesThisRound: [],
    strokeLog: [],
    members: [{
      userId: input.host.id,
      name: input.host.name,
      avatar: input.host.avatar ?? null,
      score: 0,
      active: true,
    }],
    sessionsRecorded: false,
  };
  scribblRooms.set(code, room);
  return room;
}

export async function getScribblRoom(code: string): Promise<ScribblRoomState | null> {
  const existing = scribblRooms.get(code);
  if (existing) return existing;
  const roomRow = await withRetry(() => prisma.scribblRoom.findUnique({
    where: { code: code.toUpperCase() },
    include: {
      host: { select: { id: true, name: true, avatar: true } },
      rounds: {
        select: {
          drawerId: true,
          drawer: { select: { id: true, name: true, avatar: true } },
          guesses: {
            select: {
              guesserId: true,
              guesser: { select: { id: true, name: true, avatar: true } },
              pointsAwarded: true,
              correct: true,
            },
          },
        },
      },
    },
  }));
  if (!roomRow) return null;

  // Scribbl has no ScribblRoomMember table. Rebuild members from anyone who
  // has appeared as drawer or guesser in this room's persisted rounds, plus
  // the host. Scores are reconstructed from guess.pointsAwarded plus the drawer
  // bonus for each correct guess.
  const memberMap = new Map<string, { userId: string; name: string; avatar: string | null; score: number; active: boolean }>();
  memberMap.set(roomRow.host.id, {
    userId: roomRow.host.id,
    name: roomRow.host.name,
    avatar: roomRow.host.avatar,
    score: 0,
    active: false,
  });
  for (const round of roomRow.rounds) {
    if (round.drawer && !memberMap.has(round.drawer.id)) {
      memberMap.set(round.drawer.id, {
        userId: round.drawer.id,
        name: round.drawer.name,
        avatar: round.drawer.avatar,
        score: 0,
        active: false,
      });
    }
    for (const guess of round.guesses) {
      const existingMember = memberMap.get(guess.guesserId);
      if (existingMember) {
        existingMember.score += guess.pointsAwarded;
      } else if (guess.guesser) {
        memberMap.set(guess.guesserId, {
          userId: guess.guesserId,
          name: guess.guesser.name,
          avatar: guess.guesser.avatar,
          score: guess.pointsAwarded,
          active: false,
        });
      }
    }
  }

  for (const [drawerId, bonus] of drawerBonusByUser(roomRow.rounds)) {
    const drawerMember = memberMap.get(drawerId);
    if (drawerMember) drawerMember.score += bonus;
  }

  const room: ScribblRoomState = {
    code: roomRow.code,
    gameId: SCRIBBL_GAME_ID,
    hostUserId: roomRow.hostId,
    createdAt: roomRow.createdAt.getTime(),
    lastActivityAt: Date.now(),
    roomId: roomRow.id,
    status: roomRow.status,
    roundCount: roomRow.roundCount,
    roundDurationSeconds: roomRow.roundDurationSeconds,
    currentRound: 0,
    drawerIndex: 0,
    currentDrawerId: null,
    promptWord: null,
    wordOptions: null,
    choiceEndsAt: null,
    choiceTimer: null,
    usedWords: new Set<string>(),
    roundStartedAt: null,
    roundTimer: null,
    nextRoundTimer: null,
    strokeWindowStartedAt: 0,
    strokeCount: 0,
    strokeBudget: STROKE_BUCKET_MAX,
    strokeBudgetUpdatedAt: Date.now(),
    solvedThisRound: new Set<string>(),
    guessesThisRound: [],
    strokeLog: [],
    members: Array.from(memberMap.values()),
    sessionsRecorded: roomRow.status === 'FINISHED',
  };
  scribblRooms.set(room.code, room);
  return room;
}

export async function joinScribblRoom(input: {
  code: string;
  user: { id: string; name: string; avatar?: string | null };
}): Promise<ScribblRoomState> {
  const room = await getScribblRoom(input.code);
  if (!room) throw new Error('ROOM_NOT_FOUND');
  const existing = room.members.find((member) => member.userId === input.user.id);
  if (!canJoinRoom(room.status, Boolean(existing))) throw new Error('ROOM_ALREADY_STARTED');
  if (existing) {
    existing.active = true;
  } else {
    room.members.push({
      userId: input.user.id,
      name: input.user.name,
      avatar: input.user.avatar ?? null,
      score: 0,
      active: true,
    });
  }
  room.lastActivityAt = Date.now();
  return room;
}

export async function scribblWordOptions(room: ScribblRoomState): Promise<string[]> {
  const prompts = await withRetry(() => prisma.scribblPrompt.findMany({
    where: { active: true },
    select: { word: true },
  }));
  const options = pickWordOptions(prompts.map((prompt) => prompt.word), room.usedWords);
  if (options.length === 0) throw new Error('NO_PROMPTS');
  return options;
}

export function completeScribblGame(room: ScribblRoomState): Promise<void> {
  if (room.status === 'FINISHED') return Promise.resolve();
  if (room.finalizingPromise) return room.finalizingPromise;
  room.finalizingPromise = doCompleteScribblGame(room);
  return room.finalizingPromise;
}

async function doCompleteScribblGame(room: ScribblRoomState): Promise<void> {
  room.status = 'FINISHED';
  clearRoomTimers(room);
  await withRetry(() => prisma.scribblRoom.update({
    where: { id: room.roomId },
    data: { status: 'FINISHED', endedAt: new Date() },
    select: { id: true },
  }));
  if (!room.sessionsRecorded) {
    room.sessionsRecorded = true;
    await recordGameSessionsBatch(room.members.map((member) => ({
      gameId: SCRIBBL_GAME_ID,
      userId: member.userId,
      score: member.score,
      durationSeconds: null,
    })));
  }
}
