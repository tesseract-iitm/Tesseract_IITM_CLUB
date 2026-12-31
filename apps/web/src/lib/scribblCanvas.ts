import type { StrokePoint, StrokeSegment } from './strokeBuffer';

export const CANVAS_WIDTH = 960;
export const CANVAS_HEIGHT = 540;

// Canvas does not resolve CSS variables, so brush colours must be literal values.
export const BRUSH_COLORS = [
  { name: 'Black', value: '#16161a' },
  { name: 'Grey', value: '#8a8f98' },
  { name: 'White', value: '#ffffff' },
  { name: 'Red', value: '#e02f2f' },
  { name: 'Orange', value: '#ff8a3b' },
  { name: 'Yellow', value: '#ffd021' },
  { name: 'Lime', value: '#7ccf35' },
  { name: 'Green', value: '#1f8f4a' },
  { name: 'Teal', value: '#1fb5a8' },
  { name: 'Sky', value: '#3bb0ff' },
  { name: 'Blue', value: '#2450d8' },
  { name: 'Purple', value: '#8b3fe0' },
  { name: 'Pink', value: '#ff6fae' },
  { name: 'Brown', value: '#8a5230' },
  { name: 'Skin', value: '#f2c29b' },
] as const;

export const BRUSH_SIZES = [4, 8, 16, 32] as const;

// Movements shorter than this add traffic without changing the picture.
export const MIN_POINT_DISTANCE = 2;

export function farEnough(from: StrokePoint, to: StrokePoint): boolean {
  return Math.hypot(to.x - from.x, to.y - from.y) >= MIN_POINT_DISTANCE;
}

export function toCanvasPoint(
  rect: { left: number; top: number; width: number; height: number },
  clientX: number,
  clientY: number,
): StrokePoint {
  return {
    x: Math.round(((clientX - rect.left) / rect.width) * CANVAS_WIDTH),
    y: Math.round(((clientY - rect.top) / rect.height) * CANVAS_HEIGHT),
  };
}

export function drawSegments(canvas: HTMLCanvasElement | null, segments: StrokeSegment[]): void {
  const context = canvas?.getContext('2d');
  if (!context) return;
  context.lineCap = 'round';
  context.lineJoin = 'round';
  for (const { from, to, color, size, erase } of segments) {
    context.globalCompositeOperation = erase ? 'destination-out' : 'source-over';
    context.beginPath();
    if (from.x === to.x && from.y === to.y) {
      // A tap has no length, and browsers disagree on drawing zero-length lines.
      context.fillStyle = color;
      context.arc(from.x, from.y, size / 2, 0, Math.PI * 2);
      context.fill();
    } else {
      context.strokeStyle = color;
      context.lineWidth = size;
      context.moveTo(from.x, from.y);
      context.lineTo(to.x, to.y);
      context.stroke();
    }
  }
  context.globalCompositeOperation = 'source-over';
}

export function clearCanvas(canvas: HTMLCanvasElement | null): void {
  canvas?.getContext('2d')?.clearRect(0, 0, canvas.width, canvas.height);
}
