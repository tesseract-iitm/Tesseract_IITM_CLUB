// Pure Type Wars race rules. No DB, socket or logger imports so they can be
// unit-tested directly.

/** How long a dropped connection keeps its place in a running race. */
export const DISCONNECT_GRACE_MS = 10_000;

const MIN_RACE_MS = 90_000;
const MAX_RACE_MS = 10 * 60_000;
// 600 ms per character is 20 WPM, so slow typists can still finish long passages.
const MS_PER_CHAR = 600;

export function raceTimeLimitMs(passageLength: number): number {
  return Math.min(MAX_RACE_MS, Math.max(MIN_RACE_MS, passageLength * MS_PER_CHAR));
}

/**
 * Makes a passage typeable in the single-line race input. Curly quotes, long
 * dashes and line breaks have no matching key there, and `sanitizeText` leaves
 * `&`, `<` and `>` HTML-escaped. The result is only ever rendered as text.
 */
export function normalizePassageText(text: string): string {
  return text
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/[\u2018\u2019\u201A\u2032]/g, "'")
    .replace(/[\u201C\u201D\u201E\u2033]/g, '"')
    .replace(/[\u2010-\u2015\u2212]/g, '-')
    .replace(/\u2026/g, '...')
    .replace(/[\u200B-\u200D\uFEFF]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

export interface RankableRacer {
  userId: string;
  finished: boolean;
  finishedAt: number | null;
  wpm: number;
  accuracy: number;
}

/**
 * Ranks finishers by speed. WPM only counts correct characters, so mashing keys
 * to reach the end first does not win. Racers who did not finish get no rank.
 */
export function rankRacers(racers: RankableRacer[]): Map<string, number> {
  const finishers = racers
    .filter((racer) => racer.finished)
    .sort((a, b) =>
      b.wpm - a.wpm
      || b.accuracy - a.accuracy
      || (a.finishedAt ?? Number.MAX_SAFE_INTEGER) - (b.finishedAt ?? Number.MAX_SAFE_INTEGER));
  return new Map(finishers.map((racer, index) => [racer.userId, index + 1]));
}

export interface RacerPresence {
  active: boolean;
  finished: boolean;
  /** When the connection dropped; 0 when the racer left or never connected. */
  disconnectedAt: number;
}

/** True once nobody who could still finish is left in the race. */
export function isRaceOver(racers: RacerPresence[], now: number): boolean {
  return racers.every((racer) =>
    racer.finished || (!racer.active && now - racer.disconnectedAt >= DISCONNECT_GRACE_MS));
}

/** Keeps the host while they are connected, otherwise hands over to someone who is. */
export function pickHost(
  currentHostId: string,
  racers: Array<{ userId: string; active: boolean }>,
): string {
  const connected = racers.filter((racer) => racer.active);
  if (connected.length === 0 || connected.some((racer) => racer.userId === currentHostId)) {
    return currentHostId;
  }
  return connected[0].userId;
}
