import assert from 'node:assert/strict';
import test from 'node:test';
import { BRUSH_COLORS, drawSegments, farEnough, toCanvasPoint } from '../src/lib/scribblCanvas.ts';

test('every brush colour is a literal the canvas can use', () => {
  for (const { value } of BRUSH_COLORS) assert.match(value, /^#[0-9a-f]{6}$/);
  assert.equal(new Set(BRUSH_COLORS.map((color) => color.value)).size, BRUSH_COLORS.length);
});

test('maps pointer positions to canvas pixels at any display size', () => {
  const rect = { left: 10, top: 20, width: 480, height: 270 };
  assert.deepEqual(toCanvasPoint(rect, 10, 20), { x: 0, y: 0 });
  assert.deepEqual(toCanvasPoint(rect, 250, 155), { x: 480, y: 270 });
});

test('skips movements too small to see', () => {
  assert.equal(farEnough({ x: 0, y: 0 }, { x: 1, y: 1 }), false);
  assert.equal(farEnough({ x: 0, y: 0 }, { x: 2, y: 0 }), true);
});

test('draws a tap as a dot and a movement as a line', () => {
  const calls: string[] = [];
  const context = new Proxy({} as Record<string, unknown>, {
    get: (_, name) => (...args: unknown[]) => calls.push(`${String(name)}:${args.length}`),
    set: () => true,
  });
  const canvas = { getContext: () => context } as unknown as HTMLCanvasElement;
  const base = { strokeId: 1, color: '#e02f2f', size: 8, from: { x: 5, y: 5 } };
  drawSegments(canvas, [{ ...base, to: { x: 5, y: 5 } }]);
  assert.deepEqual(calls, ['beginPath:0', 'arc:5', 'fill:0']);
  calls.length = 0;
  drawSegments(canvas, [{ ...base, to: { x: 9, y: 5 } }]);
  assert.deepEqual(calls, ['beginPath:0', 'moveTo:2', 'lineTo:2', 'stroke:0']);
});
