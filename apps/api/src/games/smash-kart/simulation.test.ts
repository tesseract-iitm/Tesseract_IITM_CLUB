import test from 'node:test';
import assert from 'node:assert/strict';
import {
  CENTERLINE,
  ITEM_RESPAWN_MS,
  MAX_PLAYERS,
  computeKartScore,
  computeRanking,
  createRaceWorld,
  distanceToTrackCenter,
  getGridSlotTransform,
  stepRaceWorld,
} from './simulation.js';

test('getGridSlotTransform places all 12 staggered grid slots within track bounds', () => {
  for (let i = 0; i < MAX_PLAYERS; i += 1) {
    const { pos, angle } = getGridSlotTransform(i);
    assert.ok(Number.isFinite(pos.x) && Number.isFinite(pos.y));
    assert.ok(Number.isFinite(angle));
    assert.ok(distanceToTrackCenter(pos) <= 40, `slot ${i} should start near track centerline`);
  }
});

test('last place kart receives lastPlaceBoost after 3s when racing with multiple karts', () => {
  const world = createRaceWorld([
    { id: 'p1', userId: 'u1', name: 'Leader', color: '#ff3b3b', isBot: false, active: true },
    { id: 'p2', userId: 'u2', name: 'Trailer', color: '#3bb0ff', isBot: false, active: true },
  ]);

  // Advance p1 ahead along the track and elapse > 3s
  world.karts[0]!.pos = { ...CENTERLINE[2]! };
  world.karts[0]!.nextCheckpoint = 3;
  world.elapsedMs = 3500;

  stepRaceWorld(world, 0.05);

  assert.equal(world.karts[0]!.lastPlaceBoost, false);
  assert.equal(world.karts[1]!.lastPlaceBoost, true);
});

test('item box respawns after 15 seconds and banana peel slows colliding karts', () => {
  const world = createRaceWorld([
    { id: 'p1', userId: 'u1', name: 'Racer 1', color: '#ff3b3b', isBot: false, active: true },
    { id: 'p2', userId: 'u2', name: 'Racer 2', color: '#3bb0ff', isBot: false, active: true },
  ]);

  const box = world.items[0]!;
  world.karts[0]!.pos = { ...box.pos };
  const pickupEvents = stepRaceWorld(world, 0.05);

  assert.equal(box.active, false);
  assert.equal(box.respawnAtMs, world.elapsedMs + ITEM_RESPAWN_MS);
  assert.ok(pickupEvents.some((e) => e.type === 'ITEM_PICKUP' && e.kartId === 'p1'));

  // Fast forward just before 15s -> still inactive
  world.elapsedMs += ITEM_RESPAWN_MS - 100;
  stepRaceWorld(world, 0.05);
  assert.equal(box.active, false);

  // Fast forward past 15s -> active again
  world.elapsedMs += 200;
  stepRaceWorld(world, 0.05);
  assert.equal(box.active, true);

  // Place an armed peel on p2 and verify peel hit event
  world.peels.push({
    id: 1,
    ownerId: 'p1',
    armedAtMs: 0,
    pos: { ...world.karts[1]!.pos },
  });
  world.karts[1]!.speed = 120;
  const hitEvents = stepRaceWorld(world, 0.05);
  assert.ok(hitEvents.some((e) => e.type === 'PEEL_HIT' && e.kartId === 'p2'));
  assert.equal(world.peels.length, 0);
  assert.ok(world.karts[1]!.hitUntilMs > world.elapsedMs);
});

test('final lap siren fires once when first kart enters final lap and race finishes cleanly', () => {
  const world = createRaceWorld(
    [
      { id: 'p1', userId: 'u1', name: 'Racer 1', color: '#ff3b3b', isBot: false, active: true },
      { id: 'p2', userId: 'u2', name: 'Racer 2', color: '#3bb0ff', isBot: false, active: true },
    ],
    2, // 2-lap race: lap 1 -> lap 2 is final lap
  );

  // Trigger lap 1 completion for p1 (which enters lap 2 = final lap)
  const p1 = world.karts[0]!;
  p1.lap = 0;
  p1.nextCheckpoint = CENTERLINE.length - 1;
  p1.pos = { ...CENTERLINE[CENTERLINE.length - 1]! };
  stepRaceWorld(world, 0.05);

  // Cross checkpoint 0 to complete lap 1 -> triggers FINAL_LAP_SIREN
  p1.pos = { ...CENTERLINE[0]! };
  const lap1Events = stepRaceWorld(world, 0.05);
  assert.equal(p1.lap, 1);
  assert.ok(lap1Events.some((e) => e.type === 'FINAL_LAP_SIREN' && e.kartId === 'p1'));

  // Second kart entering final lap should NOT re-trigger siren
  const p2 = world.karts[1]!;
  p2.nextCheckpoint = CENTERLINE.length;
  p2.pos = { ...CENTERLINE[0]! };
  const p2Events = stepRaceWorld(world, 0.05);
  assert.equal(p2Events.some((e) => e.type === 'FINAL_LAP_SIREN'), false);

  // Complete lap 2 for p1 -> kart finishes
  p1.nextCheckpoint = CENTERLINE.length * 2;
  p1.pos = { ...CENTERLINE[0]! };
  const finishEvents = stepRaceWorld(world, 0.05);
  assert.equal(p1.lap, 2);
  assert.ok(p1.finishedAtMs !== null);
  assert.ok(finishEvents.some((e) => e.type === 'KART_FINISHED' && e.kartId === 'p1' && e.rank === 1));

  const ranking = computeRanking(world.karts);
  assert.equal(ranking[0]!.id, 'p1');
  const score = computeKartScore({
    rank: 1,
    totalKarts: 2,
    lapsCompleted: 2,
    finishTimeMs: p1.finishedAtMs,
    finished: true,
  });
  assert.ok(score > 0);
});
