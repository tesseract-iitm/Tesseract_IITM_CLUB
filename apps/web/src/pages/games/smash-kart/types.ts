export const TRACK_W = 960;
export const TRACK_H = 540;
export const TRACK_HALF_WIDTH = 56;
export const MAX_RACE_TIME_MS = 240_000;

export type Vec = { x: number; y: number };
export type ItemType = 'boost' | 'peel';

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

export interface SnapshotPeel {
  id: number;
  x: number;
  y: number;
}

export interface SnapshotItemBox {
  id: number;
  x: number;
  y: number;
  active: boolean;
}

export interface RaceSnapshot {
  t: number;
  tick: number;
  karts: CompactKartSnapshot[];
  peels: SnapshotPeel[];
  items: SnapshotItemBox[];
}

export type RaceDiscreteEvent =
  | { type: 'ITEM_PICKUP'; kartId: string; item: ItemType }
  | { type: 'ITEM_USE'; kartId: string; item: ItemType }
  | { type: 'PEEL_HIT'; kartId: string }
  | { type: 'LAP_COMPLETE'; kartId: string; lap: number; lapTimeMs: number }
  | { type: 'FINAL_LAP_SIREN'; kartId: string }
  | { type: 'KART_FINISHED'; kartId: string; finishTimeMs: number; rank: number };

export interface TimedSnapshot {
  receivedAt: number;
  snapshot: RaceSnapshot;
}

export function formatRaceTime(ms: number): string {
  const s = Math.max(0, ms / 1000);
  const mm = Math.floor(s / 60);
  const ss = Math.floor(s % 60);
  const cs = Math.floor((s * 100) % 100);
  return `${String(mm).padStart(2, '0')}:${String(ss).padStart(2, '0')}.${String(cs).padStart(2, '0')}`;
}
