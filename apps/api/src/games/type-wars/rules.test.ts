import assert from 'node:assert/strict';
import test from 'node:test';
import {
  DISCONNECT_GRACE_MS,
  isRaceOver,
  normalizePassageText,
  pickHost,
  raceTimeLimitMs,
  rankRacers,
} from './rules.js';

const racer = (userId: string, wpm: number, finishedAt: number | null, accuracy = 100) => ({
  userId, wpm, accuracy, finishedAt, finished: finishedAt !== null,
});

test('the fastest correct typist wins, not whoever reaches the end first', () => {
  const ranks = rankRacers([racer('masher', 20, 1000, 15), racer('typist', 70, 5000)]);
  assert.deepEqual([...ranks], [['typist', 1], ['masher', 2]]);
});

test('equal speed is decided by accuracy, then by finishing time', () => {
  const ranks = rankRacers([racer('late', 60, 3000), racer('sloppy', 60, 1000, 90), racer('early', 60, 2000)]);
  assert.deepEqual([...ranks.keys()], ['early', 'late', 'sloppy']);
});

test('racers who did not finish are not ranked', () => {
  const ranks = rankRacers([racer('quit', 0, null), racer('done', 30, 1000)]);
  assert.equal(ranks.get('done'), 1);
  assert.equal(ranks.has('quit'), false);
});

test('a race waits for connected racers and for a dropped one during the grace period', () => {
  const now = 1_000_000;
  const done = { active: true, finished: true, disconnectedAt: 0 };
  assert.equal(isRaceOver([done, { active: true, finished: false, disconnectedAt: 0 }], now), false);
  assert.equal(isRaceOver([done, { active: false, finished: false, disconnectedAt: now - 1000 }], now), false);
  assert.equal(isRaceOver([done, { active: false, finished: false, disconnectedAt: now - DISCONNECT_GRACE_MS }], now), true);
  assert.equal(isRaceOver([done, { active: false, finished: false, disconnectedAt: 0 }], now), true);
});

test('the host only changes when they are gone and someone else is connected', () => {
  const a = { userId: 'a', active: true };
  const b = { userId: 'b', active: true };
  assert.equal(pickHost('a', [a, b]), 'a');
  assert.equal(pickHost('a', [{ ...a, active: false }, b]), 'b');
  assert.equal(pickHost('a', [b]), 'b');
  assert.equal(pickHost('a', [{ ...a, active: false }]), 'a');
});

test('the time limit grows with the passage, within bounds', () => {
  assert.equal(raceTimeLimitMs(90), 90_000);
  assert.equal(raceTimeLimitMs(500), 300_000);
  assert.equal(raceTimeLimitMs(3000), 600_000);
});

test('passages only keep characters a keyboard can type', () => {
  assert.equal(
    normalizePassageText(' “Don’t stop”\n\nshe said — twice…  A &amp; B &lt; C '),
    '"Don\'t stop" she said - twice... A & B < C',
  );
});
