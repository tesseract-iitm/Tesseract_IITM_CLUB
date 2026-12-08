import { Router, type Request, type Response } from 'express';
import { z } from 'zod';
import { prisma, withRetry } from '../../lib/prisma.js';
import { ApiResponse, ErrorCodes } from '../../utils/response.js';
import { logger } from '../../utils/logger.js';
import { gameAuth } from '../lib/gameAuth.js';
import { roomCodeSchema } from '../lib/gameSchemas.js';
import { authUser, validationError } from '../lib/http.js';
import { MAX_LAPS, MAX_PLAYERS, MIN_LAPS } from './simulation.js';
import {
  createSmashKartRoom,
  getOrLoadSmashKartRoom,
  joinSmashKartRoom,
  listPublicSmashKartLobbies,
  serializeSmashKartRoom,
  SMASH_KART_GAME_ID,
} from './state.js';

const router = Router();

const createRoomSchema = z.object({
  maxPlayers: z.number().int().min(2).max(MAX_PLAYERS).optional(),
  laps: z.number().int().min(MIN_LAPS).max(MAX_LAPS).optional(),
  fillBots: z.boolean().optional(),
  isPublic: z.boolean().optional(),
});

const createSessionSchema = z.object({
  score: z.number().int().min(0).max(100000).optional(),
  durationSeconds: z.number().int().min(0).max(86400).optional(),
});

const leaderboardQuerySchema = z.object({
  limit: z.coerce.number().int().min(1).max(50).optional(),
});

router.get('/health', (_req, res) => res.json({ ok: true, game: SMASH_KART_GAME_ID }));

router.get('/rooms', gameAuth, async (_req: Request, res: Response) => {
  try {
    const rooms = await listPublicSmashKartLobbies();
    return ApiResponse.success(res, { rooms });
  } catch (error) {
    logger.error('Failed to list Smash Kart rooms', {
      error: error instanceof Error ? error.message : String(error),
    });
    return ApiResponse.internal(res, 'Failed to list rooms');
  }
});

router.get('/history', gameAuth, async (req: Request, res: Response) => {
  try {
    const user = authUser(req, res);
    if (!user) return undefined;

    const rows = await withRetry(() => prisma.smashKartParticipant.findMany({
      where: {
        userId: user.id,
        race: { status: 'FINISHED' },
      },
      orderBy: { race: { endedAt: 'desc' } },
      take: 15,
      include: {
        race: {
          select: {
            code: true,
            laps: true,
            fillBots: true,
            endedAt: true,
            _count: { select: { participants: true } },
          },
        },
      },
    }));

    return ApiResponse.success(res, {
      history: rows.map((row) => ({
        code: row.race.code,
        rank: row.rank,
        score: row.score,
        laps: row.race.laps,
        fillBots: row.race.fillBots,
        bestLapMs: row.bestLapMs,
        finishTimeMs: row.finishTimeMs,
        humanCount: row.race._count.participants,
        endedAt: row.race.endedAt?.toISOString() ?? null,
      })),
    });
  } catch (error) {
    logger.error('Failed to fetch Smash Kart history', {
      error: error instanceof Error ? error.message : String(error),
    });
    return ApiResponse.internal(res, 'Failed to fetch race history');
  }
});

router.post('/rooms', gameAuth, async (req: Request, res: Response) => {
  try {
    const user = authUser(req, res);
    if (!user) return undefined;

    const parsed = createRoomSchema.safeParse(req.body || {});
    if (!parsed.success) return validationError(res, parsed.error);

    const room = await createSmashKartRoom({
      host: { id: user.id, name: user.name, avatar: user.avatar },
      maxPlayers: parsed.data.maxPlayers,
      laps: parsed.data.laps,
      fillBots: parsed.data.fillBots,
      isPublic: parsed.data.isPublic,
    });

    return ApiResponse.created(res, {
      code: room.code,
      room: serializeSmashKartRoom(room),
    }, 'Smash Kart room created');
  } catch (error) {
    if (error instanceof Error && error.message === 'ROOM_LIMIT_REACHED') {
      return ApiResponse.error(res, {
        code: ErrorCodes.CONFLICT,
        message: 'Maximum active Smash Kart rooms reached, try again shortly',
        status: 429,
      });
    }
    logger.error('Failed to create Smash Kart room', {
      error: error instanceof Error ? error.message : String(error),
    });
    return ApiResponse.internal(res, 'Failed to create room');
  }
});

router.post('/rooms/:code/join', gameAuth, async (req: Request, res: Response) => {
  try {
    const user = authUser(req, res);
    if (!user) return undefined;

    const parsed = roomCodeSchema.safeParse(req.params.code.toUpperCase());
    if (!parsed.success) return validationError(res, parsed.error);

    const room = await joinSmashKartRoom({
      code: parsed.data,
      user: { id: user.id, name: user.name, avatar: user.avatar },
    });

    return ApiResponse.success(res, { room: serializeSmashKartRoom(room) }, 'Joined Smash Kart room');
  } catch (error) {
    if (error instanceof Error && error.message === 'ROOM_NOT_FOUND') {
      return ApiResponse.notFound(res, 'Room not found');
    }
    if (error instanceof Error && error.message === 'ROOM_FULL') {
      return ApiResponse.error(res, {
        code: ErrorCodes.CONFLICT,
        message: 'Room is full',
        status: 409,
      });
    }
    if (error instanceof Error && error.message === 'ROOM_ALREADY_STARTED') {
      return ApiResponse.conflict(res, 'Race already started');
    }
    logger.error('Failed to join Smash Kart room', {
      code: req.params.code,
      error: error instanceof Error ? error.message : String(error),
    });
    return ApiResponse.internal(res, 'Failed to join room');
  }
});

router.get('/rooms/:code', gameAuth, async (req: Request, res: Response) => {
  try {
    const parsed = roomCodeSchema.safeParse(req.params.code.toUpperCase());
    if (!parsed.success) return validationError(res, parsed.error);

    const room = await getOrLoadSmashKartRoom(parsed.data);
    if (!room) return ApiResponse.notFound(res, 'Room not found');

    return ApiResponse.success(res, { room: serializeSmashKartRoom(room) });
  } catch (error) {
    logger.error('Failed to fetch Smash Kart room', {
      code: req.params.code,
      error: error instanceof Error ? error.message : String(error),
    });
    return ApiResponse.internal(res, 'Failed to fetch room');
  }
});

router.post('/session', gameAuth, async (req: Request, res: Response) => {
  try {
    const user = authUser(req, res);
    if (!user) return undefined;

    const parsed = createSessionSchema.safeParse(req.body || {});
    if (!parsed.success) return validationError(res, parsed.error);

    const session = await withRetry(() => prisma.gameSession.create({
      data: {
        gameId: SMASH_KART_GAME_ID,
        userId: user.id,
        score: parsed.data.score ?? 0,
        durationSeconds: parsed.data.durationSeconds ?? null,
      },
      select: {
        id: true,
        gameId: true,
        score: true,
        durationSeconds: true,
        createdAt: true,
      },
    }));

    return ApiResponse.created(res, {
      session: {
        ...session,
        createdAt: session.createdAt.toISOString(),
      },
    }, 'Smash Kart session created');
  } catch (error) {
    logger.error('Failed to create Smash Kart session', {
      error: error instanceof Error ? error.message : String(error),
    });
    return ApiResponse.internal(res, 'Failed to create game session');
  }
});

router.get('/leaderboard', async (req: Request, res: Response) => {
  try {
    const parsed = leaderboardQuerySchema.safeParse(req.query);
    if (!parsed.success) return validationError(res, parsed.error);

    const limit = parsed.data.limit ?? 10;
    const grouped = await withRetry(() => prisma.gameSession.groupBy({
      by: ['userId'],
      where: { gameId: SMASH_KART_GAME_ID },
      _count: { userId: true },
      _max: { score: true, createdAt: true },
      orderBy: { _max: { score: 'desc' } },
      take: limit,
    }));

    if (grouped.length === 0) {
      return ApiResponse.success(res, { leaderboard: [] });
    }

    const users = await withRetry(() => prisma.user.findMany({
      where: { id: { in: grouped.map((entry) => entry.userId) } },
      select: { id: true, name: true, avatar: true },
    }));
    const usersById = new Map(users.map((u) => [u.id, u]));

    const leaderboard = grouped.map((entry, index) => {
      const player = usersById.get(entry.userId);
      return {
        rank: index + 1,
        user: {
          id: entry.userId,
          name: player?.name || 'Unknown Player',
          avatar: player?.avatar || null,
        },
        sessions: entry._count.userId,
        bestScore: entry._max?.score ?? 0,
        lastPlayedAt: entry._max?.createdAt?.toISOString() || null,
      };
    });

    return ApiResponse.success(res, { leaderboard });
  } catch (error) {
    logger.error('Failed to fetch Smash Kart leaderboard', {
      error: error instanceof Error ? error.message : String(error),
    });
    return ApiResponse.internal(res, 'Failed to fetch leaderboard');
  }
});

export { router as smashKartRouter };
