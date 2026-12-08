export const TRACK_W = 960;
export const TRACK_H = 540;
export const TRACK_HALF_WIDTH = 56;
export const DEFAULT_LAPS = 3;
export const MIN_LAPS = 1;
export const MAX_LAPS = 5;
export const MAX_PLAYERS = 12;
export const MIN_GRID_WITH_BOTS = 5;
export const ITEM_RESPAWN_MS = 15_000;
export const MAX_RACE_TIME_MS = 240_000;
export const FINISH_GRACE_MS = 25_000;
export const SERVER_TICK_HZ = 20;
export const SERVER_TICK_MS = 1000 / SERVER_TICK_HZ;

export type Vec = { x: number; y: number };
export type ItemType = 'boost' | 'peel';

export interface KartInput {
  seq: number;
  throttle: number;
  steer: number;
  useItem: boolean;
}

export interface KartState {
  id: string;
  userId: string | null;
  name: string;
  color: string;
  isBot: boolean;
  active: boolean;
  pos: Vec;
  vel: Vec;
  angle: number;
  speed: number;
  lap: number;
  nextCheckpoint: number;
  lapStartedAtMs: number;
  bestLapMs: number | null;
  finishedAtMs: number | null;
  boostUntilMs: number;
  hitUntilMs: number;
  heldItem: ItemType | null;
  lastPlaceBoost: boolean;
  input: KartInput;
  lastAckSeq: number;
  botItemUseAtMs: number | null;
}

export interface BananaPeel {
  id: number;
  pos: Vec;
  ownerId: string;
  armedAtMs: number;
}

export interface ItemBox {
  id: number;
  pos: Vec;
  active: boolean;
  respawnAtMs: number;
}

export type RaceDiscreteEvent =
  | { type: 'ITEM_PICKUP'; kartId: string; item: ItemType }
  | { type: 'ITEM_USE'; kartId: string; item: ItemType }
  | { type: 'PEEL_HIT'; kartId: string }
  | { type: 'LAP_COMPLETE'; kartId: string; lap: number; lapTimeMs: number }
  | { type: 'FINAL_LAP_SIREN'; kartId: string }
  | { type: 'KART_FINISHED'; kartId: string; finishTimeMs: number; rank: number };

export interface RaceWorld {
  totalLaps: number;
  elapsedMs: number;
  tick: number;
  karts: KartState[];
  peels: BananaPeel[];
  items: ItemBox[];
  peelSeed: number;
  finalLapSirenTriggered: boolean;
  firstFinishAtMs: number | null;
}

export const CENTERLINE: Vec[] = [
  { x: 200, y: 120 },
  { x: 460, y: 90 },
  { x: 720, y: 110 },
  { x: 860, y: 200 },
  { x: 820, y: 330 },
  { x: 660, y: 420 },
  { x: 480, y: 430 },
  { x: 300, y: 410 },
  { x: 140, y: 330 },
  { x: 110, y: 220 },
];

export const CHECKPOINTS = CENTERLINE.map((p, idx) => ({ ...p, idx }));

export const KART_PALETTE = [
  '#ff3b3b',
  '#3bb0ff',
  '#5eff7a',
  '#a855f7',
  '#ff8a3b',
  '#ffd93b',
  '#ec4899',
  '#14b8a6',
  '#f43f5e',
  '#84cc16',
  '#38bdf8',
  '#e879f9',
] as const;

export const BOT_NAMES = [
  'CPU·NEON',
  'CPU·VOLT',
  'CPU·PIXEL',
  'CPU·RUSH',
  'CPU·TURBO',
  'CPU·APEX',
  'CPU·DRIFT',
  'CPU·NITRO',
  'CPU·PULSE',
  'CPU·SPARK',
  'CPU·BLITZ',
] as const;

export function dist(a: Vec, b: Vec): number {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

export function pointToSegment(p: Vec, a: Vec, b: Vec): number {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const len2 = dx * dx + dy * dy;
  if (len2 === 0) return dist(p, a);
  let t = ((p.x - a.x) * dx + (p.y - a.y) * dy) / len2;
  t = Math.max(0, Math.min(1, t));
  return Math.hypot(p.x - (a.x + t * dx), p.y - (a.y + t * dy));
}

export function distanceToTrackCenter(p: Vec): number {
  let min = Infinity;
  for (let i = 0; i < CENTERLINE.length; i += 1) {
    const a = CENTERLINE[i]!;
    const b = CENTERLINE[(i + 1) % CENTERLINE.length]!;
    min = Math.min(min, pointToSegment(p, a, b));
  }
  return min;
}

/**
 * Walks backward along the closed centerline from CENTERLINE[0] by `backDist`
 * pixels and offsets laterally by `lateralOffset`, guaranteeing every grid slot
 * (up to 12 karts) starts cleanly on the paved track facing forward.
 */
export function getGridSlotTransform(slotIndex: number): { pos: Vec; angle: number } {
  const row = Math.floor(slotIndex / 2);
  const side = slotIndex % 2 === 0 ? -1 : 1;
  let remaining = 16 + row * 24;
  const lateralOffset = side * 16;

  let curIdx = 0;
  let prevIdx = CENTERLINE.length - 1;

  for (let steps = 0; steps < CENTERLINE.length; steps += 1) {
    const cur = CENTERLINE[curIdx]!;
    const prev = CENTERLINE[prevIdx]!;
    const segDx = cur.x - prev.x;
    const segDy = cur.y - prev.y;
    const segLen = Math.hypot(segDx, segDy) || 1;

    if (remaining <= segLen) {
      const fx = segDx / segLen;
      const fy = segDy / segLen;
      const lx = -fy;
      const ly = fx;
      const cx = cur.x - fx * remaining;
      const cy = cur.y - fy * remaining;
      return {
        pos: {
          x: Math.max(16, Math.min(TRACK_W - 16, cx + lx * lateralOffset)),
          y: Math.max(16, Math.min(TRACK_H - 16, cy + ly * lateralOffset)),
        },
        angle: Math.atan2(fy, fx),
      };
    }

    remaining -= segLen;
    curIdx = prevIdx;
    prevIdx = (prevIdx - 1 + CENTERLINE.length) % CENTERLINE.length;
  }

  const start = CENTERLINE[0]!;
  const next = CENTERLINE[1]!;
  return {
    pos: { x: start.x, y: start.y },
    angle: Math.atan2(next.y - start.y, next.x - start.x),
  };
}

export interface GridEntrant {
  id: string;
  userId: string | null;
  name: string;
  color: string;
  isBot: boolean;
  active: boolean;
}

export function createRaceWorld(entrants: GridEntrant[], totalLaps = DEFAULT_LAPS): RaceWorld {
  const clampedLaps = Math.max(MIN_LAPS, Math.min(MAX_LAPS, totalLaps));
  const karts: KartState[] = entrants.map((entrant, idx) => {
    const transform = getGridSlotTransform(idx);
    return {
      id: entrant.id,
      userId: entrant.userId,
      name: entrant.name,
      color: entrant.color,
      isBot: entrant.isBot,
      active: entrant.active,
      pos: { ...transform.pos },
      vel: { x: 0, y: 0 },
      angle: transform.angle,
      speed: 0,
      lap: 0,
      nextCheckpoint: 1,
      lapStartedAtMs: 0,
      bestLapMs: null,
      finishedAtMs: null,
      boostUntilMs: 0,
      hitUntilMs: 0,
      heldItem: null,
      lastPlaceBoost: false,
      input: { seq: 0, throttle: 0, steer: 0, useItem: false },
      lastAckSeq: 0,
      botItemUseAtMs: null,
    };
  });

  const itemIndices = entrants.length > 6 ? [2, 4, 6, 8] : [2, 5, 8];
  const items: ItemBox[] = itemIndices.map((idx, i) => ({
    id: i,
    pos: { ...CENTERLINE[idx]! },
    active: true,
    respawnAtMs: 0,
  }));

  return {
    totalLaps: clampedLaps,
    elapsedMs: 0,
    tick: 0,
    karts,
    peels: [],
    items,
    peelSeed: 0,
    finalLapSirenTriggered: false,
    firstFinishAtMs: null,
  };
}

export function computeRanking(karts: readonly KartState[]): KartState[] {
  return [...karts].sort((a, b) => {
    if (a.finishedAtMs !== null && b.finishedAtMs !== null) {
      return a.finishedAtMs - b.finishedAtMs;
    }
    if (a.finishedAtMs !== null) return -1;
    if (b.finishedAtMs !== null) return 1;
    if (b.lap !== a.lap) return b.lap - a.lap;
    const aNext = CHECKPOINTS[a.nextCheckpoint % CHECKPOINTS.length]!;
    const bNext = CHECKPOINTS[b.nextCheckpoint % CHECKPOINTS.length]!;
    const da = a.nextCheckpoint * 1000 - dist(a.pos, aNext);
    const db = b.nextCheckpoint * 1000 - dist(b.pos, bNext);
    return db - da;
  });
}

export function computeKartScore(opts: {
  rank: number;
  totalKarts: number;
  lapsCompleted: number;
  finishTimeMs: number | null;
  finished: boolean;
}): number {
  const placeBonus = opts.finished
    ? Math.max(100, (opts.totalKarts - opts.rank + 1) * 150)
    : 0;
  const timeScore = opts.finished && opts.finishTimeMs !== null
    ? Math.max(0, Math.floor((MAX_RACE_TIME_MS / 1000 - opts.finishTimeMs / 1000) * 8))
    : 0;
  const lapBonus = opts.lapsCompleted * 50;
  return placeBonus + timeScore + lapBonus;
}

export function stepRaceWorld(world: RaceWorld, dtSeconds: number): RaceDiscreteEvent[] {
  const events: RaceDiscreteEvent[] = [];
  const dt = Math.min(0.1, Math.max(0.001, dtSeconds));
  world.elapsedMs += dt * 1000;
  world.tick += 1;
  const nowMs = world.elapsedMs;

  // Reactivate respawning item boxes (every 15 seconds per catalog rules)
  for (const item of world.items) {
    if (!item.active && nowMs >= item.respawnAtMs) {
      item.active = true;
    }
  }

  // Determine current ranking to apply "Last place gets a speed boost" rule
  const currentRanking = computeRanking(world.karts);
  const unfinishedRanking = currentRanking.filter((k) => k.finishedAtMs === null);
  const lastPlaceId =
    unfinishedRanking.length >= 2 && nowMs > 3000
      ? unfinishedRanking[unfinishedRanking.length - 1]!.id
      : null;

  for (const k of world.karts) {
    k.lastPlaceBoost = k.id === lastPlaceId;
  }

  // Step each unfinished kart
  for (const k of world.karts) {
    if (k.finishedAtMs !== null) continue;

    // Handle pending item usage (human or bot)
    if (k.heldItem) {
      const shouldUse = !k.isBot
        ? k.input.useItem
        : k.botItemUseAtMs !== null && nowMs >= k.botItemUseAtMs;

      if (shouldUse) {
        const used = k.heldItem;
        k.heldItem = null;
        k.botItemUseAtMs = null;
        k.input.useItem = false;
        if (used === 'boost') {
          k.boostUntilMs = nowMs + 2200;
        } else {
          const back = 16;
          world.peels.push({
            id: ++world.peelSeed,
            ownerId: k.id,
            armedAtMs: nowMs + 450,
            pos: {
              x: k.pos.x - Math.cos(k.angle) * back,
              y: k.pos.y - Math.sin(k.angle) * back,
            },
          });
        }
        events.push({ type: 'ITEM_USE', kartId: k.id, item: used });
      }
    } else if (!k.isBot) {
      k.input.useItem = false;
    }

    const isHit = nowMs < k.hitUntilMs;
    const isItemBoost = nowMs < k.boostUntilMs;

    let throttle = 0;
    let steer = 0;

    if (!k.isBot) {
      if (k.active) {
        throttle = Math.max(-0.6, Math.min(1, k.input.throttle));
        steer = Math.max(-1, Math.min(1, k.input.steer));
      } else {
        // Disconnected human coasts gently to a halt
        throttle = 0;
        steer = 0;
      }
      k.lastAckSeq = k.input.seq;
    } else {
      const target = CENTERLINE[k.nextCheckpoint % CENTERLINE.length]!;
      const tx = target.x - k.pos.x;
      const ty = target.y - k.pos.y;
      const targetAngle = Math.atan2(ty, tx);
      let diff = targetAngle - k.angle;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      steer = Math.max(-1, Math.min(1, diff * 3));
      const offTrack = distanceToTrackCenter(k.pos) > TRACK_HALF_WIDTH - 6;
      throttle = offTrack ? 0.65 : 1;
    }

    if (isHit) throttle *= 0.2;

    const baseTopSpeed = k.isBot ? 168 : 182;
    const itemMultiplier = isItemBoost ? 1.55 : 1;
    const catchupMultiplier = k.lastPlaceBoost ? 1.18 : 1;
    const hitMultiplier = isHit ? 0.4 : 1;
    const maxSpeed = baseTopSpeed * itemMultiplier * catchupMultiplier * hitMultiplier;

    const accel = 240 * throttle;
    const friction = 1.6;

    k.speed += accel * dt;
    k.speed -= k.speed * friction * dt;
    k.speed = Math.max(-maxSpeed * 0.4, Math.min(maxSpeed, k.speed));

    const speedRatio = Math.min(1, Math.abs(k.speed) / Math.max(1, maxSpeed));
    k.angle += steer * 2.4 * dt * (0.4 + speedRatio * 0.8);

    k.vel.x = Math.cos(k.angle) * k.speed;
    k.vel.y = Math.sin(k.angle) * k.speed;
    k.pos.x += k.vel.x * dt;
    k.pos.y += k.vel.y * dt;

    // Off-track penalty & gentle recovery nudge
    const dToCenter = distanceToTrackCenter(k.pos);
    if (dToCenter > TRACK_HALF_WIDTH) {
      k.speed *= 0.92;
      const overshoot = dToCenter - TRACK_HALF_WIDTH;
      let nearest = CENTERLINE[0]!;
      let best = Infinity;
      for (const c of CENTERLINE) {
        const d = dist(c, k.pos);
        if (d < best) {
          best = d;
          nearest = c;
        }
      }
      const nx = nearest.x - k.pos.x;
      const ny = nearest.y - k.pos.y;
      const nlen = Math.hypot(nx, ny) || 1;
      k.pos.x += (nx / nlen) * overshoot * 0.6 * dt * 60;
      k.pos.y += (ny / nlen) * overshoot * 0.6 * dt * 60;
    }

    k.pos.x = Math.max(10, Math.min(TRACK_W - 10, k.pos.x));
    k.pos.y = Math.max(10, Math.min(TRACK_H - 10, k.pos.y));

    // Checkpoint & lap progression (lap increments upon crossing start/finish line CENTERLINE[0])
    const cp = CHECKPOINTS[k.nextCheckpoint % CHECKPOINTS.length]!;
    if (dist(k.pos, cp) < 80) {
      k.nextCheckpoint += 1;
      if (k.nextCheckpoint > 1 && (k.nextCheckpoint - 1) % CHECKPOINTS.length === 0) {
        const lapTimeMs = Math.round(nowMs - k.lapStartedAtMs);
        k.lap += 1;
        k.lapStartedAtMs = nowMs;
        if (k.bestLapMs === null || lapTimeMs < k.bestLapMs) {
          k.bestLapMs = lapTimeMs;
        }
        events.push({ type: 'LAP_COMPLETE', kartId: k.id, lap: k.lap, lapTimeMs });

        // Trigger final-lap siren when the leader enters the final lap
        if (k.lap === world.totalLaps - 1 && !world.finalLapSirenTriggered) {
          world.finalLapSirenTriggered = true;
          events.push({ type: 'FINAL_LAP_SIREN', kartId: k.id });
        }

        if (k.lap >= world.totalLaps) {
          k.finishedAtMs = nowMs;
          if (world.firstFinishAtMs === null) {
            world.firstFinishAtMs = nowMs;
          }
        }
      }
    }

    // Banana peel collisions
    for (let i = world.peels.length - 1; i >= 0; i -= 1) {
      const peel = world.peels[i]!;
      const selfProtected = peel.ownerId === k.id && nowMs < peel.armedAtMs;
      if (selfProtected) continue;
      if (dist(k.pos, peel.pos) < 12) {
        k.hitUntilMs = nowMs + 950;
        k.speed *= 0.2;
        world.peels.splice(i, 1);
        events.push({ type: 'PEEL_HIT', kartId: k.id });
      }
    }

    // Item box pickups (both humans & bots; last place has higher boost odds)
    if (!k.heldItem) {
      for (const item of world.items) {
        if (item.active && dist(k.pos, item.pos) < 18) {
          item.active = false;
          item.respawnAtMs = nowMs + ITEM_RESPAWN_MS;
          const boostOdds = k.lastPlaceBoost ? 0.85 : 0.55;
          const pick: ItemType = Math.random() < boostOdds ? 'boost' : 'peel';
          k.heldItem = pick;
          if (k.isBot) {
            k.botItemUseAtMs = nowMs + 800 + Math.random() * 2200;
          }
          events.push({ type: 'ITEM_PICKUP', kartId: k.id, item: pick });
          break;
        }
      }
    }
  }

  // Kart-kart bumping
  for (let i = 0; i < world.karts.length; i += 1) {
    for (let j = i + 1; j < world.karts.length; j += 1) {
      const a = world.karts[i]!;
      const b = world.karts[j]!;
      if (a.finishedAtMs !== null || b.finishedAtMs !== null) continue;
      const d = dist(a.pos, b.pos);
      if (d < 16 && d > 0) {
        const push = (16 - d) / 2;
        const nx = (b.pos.x - a.pos.x) / d;
        const ny = (b.pos.y - a.pos.y) / d;
        a.pos.x -= nx * push;
        a.pos.y -= ny * push;
        b.pos.x += nx * push;
        b.pos.y += ny * push;
        a.speed *= 0.85;
        b.speed *= 0.85;
      }
    }
  }

  // Emit finish events with live rank
  const postRanking = computeRanking(world.karts);
  for (const k of world.karts) {
    if (k.finishedAtMs === nowMs) {
      const rank = postRanking.findIndex((entry) => entry.id === k.id) + 1;
      events.push({
        type: 'KART_FINISHED',
        kartId: k.id,
        finishTimeMs: Math.round(k.finishedAtMs),
        rank,
      });
    }
  }

  return events;
}
