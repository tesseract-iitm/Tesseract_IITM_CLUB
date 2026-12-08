import {
  CENTERLINE,
  TRACK_H,
  TRACK_HALF_WIDTH,
  TRACK_W,
  type CompactKartSnapshot,
  type RaceSnapshot,
  type TimedSnapshot,
} from './types';

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function lerpAngle(a: number, b: number, t: number): number {
  let diff = b - a;
  while (diff > Math.PI) diff -= Math.PI * 2;
  while (diff < -Math.PI) diff += Math.PI * 2;
  return a + diff * t;
}

function drawCenterline(ctx: CanvasRenderingContext2D): void {
  ctx.beginPath();
  for (let i = 0; i <= CENTERLINE.length; i += 1) {
    const p = CENTERLINE[i % CENTERLINE.length]!;
    const prev = CENTERLINE[(i - 1 + CENTERLINE.length) % CENTERLINE.length]!;
    if (i === 0) {
      ctx.moveTo(p.x, p.y);
    } else {
      const cx = (prev.x + p.x) / 2;
      const cy = (prev.y + p.y) / 2;
      ctx.quadraticCurveTo(prev.x, prev.y, cx, cy);
      ctx.lineTo(p.x, p.y);
    }
  }
  ctx.closePath();
  ctx.stroke();
}

export function interpolateSnapshot(
  buffer: TimedSnapshot[],
  renderAtMs: number,
): RaceSnapshot | null {
  if (buffer.length === 0) return null;
  if (buffer.length === 1) return buffer[0]!.snapshot;

  const targetTime = renderAtMs - 70; // ~70ms interpolation buffer for smooth 60fps remote karts

  if (targetTime <= buffer[0]!.receivedAt) {
    return buffer[0]!.snapshot;
  }

  const last = buffer[buffer.length - 1]!;
  if (targetTime >= last.receivedAt) {
    // Mild dead-reckoning for up to 120ms beyond last packet
    const extrapSec = Math.min(0.12, (targetTime - last.receivedAt) / 1000);
    return {
      ...last.snapshot,
      karts: last.snapshot.karts.map((k) => ({
        ...k,
        x: k.x + Math.cos(k.a) * k.s * extrapSec,
        y: k.y + Math.sin(k.a) * k.s * extrapSec,
      })),
    };
  }

  for (let i = 0; i < buffer.length - 1; i += 1) {
    const older = buffer[i]!;
    const newer = buffer[i + 1]!;
    if (targetTime >= older.receivedAt && targetTime <= newer.receivedAt) {
      const span = Math.max(1, newer.receivedAt - older.receivedAt);
      const alpha = Math.max(0, Math.min(1, (targetTime - older.receivedAt) / span));
      const olderById = new Map(older.snapshot.karts.map((k) => [k.id, k]));

      const karts: CompactKartSnapshot[] = newer.snapshot.karts.map((nk) => {
        const ok = olderById.get(nk.id);
        if (!ok) return nk;
        return {
          ...nk,
          x: lerp(ok.x, nk.x, alpha),
          y: lerp(ok.y, nk.y, alpha),
          a: lerpAngle(ok.a, nk.a, alpha),
          s: lerp(ok.s, nk.s, alpha),
        };
      });

      return {
        ...newer.snapshot,
        karts,
      };
    }
  }

  return last.snapshot;
}

export interface RenderOptions {
  nowMs: number;
  localUserId: string | null;
  countdownNum: number | null;
  sirenActiveUntilMs: number;
  snapshot: RaceSnapshot | null;
}

export function renderTrackAndRace(ctx: CanvasRenderingContext2D, opts: RenderOptions): void {
  const { nowMs, localUserId, countdownNum, sirenActiveUntilMs, snapshot } = opts;

  ctx.clearRect(0, 0, TRACK_W, TRACK_H);

  // Background grid
  ctx.fillStyle = '#0a0a0f';
  ctx.fillRect(0, 0, TRACK_W, TRACK_H);
  ctx.strokeStyle = 'rgba(255,255,255,0.04)';
  ctx.lineWidth = 1;
  for (let x = 0; x < TRACK_W; x += 32) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, TRACK_H);
    ctx.stroke();
  }
  for (let y = 0; y < TRACK_H; y += 32) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(TRACK_W, y);
    ctx.stroke();
  }

  // Track surface
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.strokeStyle = 'rgba(255,255,255,0.06)';
  ctx.lineWidth = TRACK_HALF_WIDTH * 2 + 6;
  drawCenterline(ctx);
  ctx.strokeStyle = '#16161e';
  ctx.lineWidth = TRACK_HALF_WIDTH * 2;
  drawCenterline(ctx);

  // Center dashed line
  ctx.setLineDash([10, 14]);
  ctx.strokeStyle = 'rgba(255,217,59,0.35)';
  ctx.lineWidth = 2;
  drawCenterline(ctx);
  ctx.setLineDash([]);

  // Checkered start/finish line
  const start = CENTERLINE[0]!;
  const next = CENTERLINE[1]!;
  const startAngle = Math.atan2(next.y - start.y, next.x - start.x);
  ctx.save();
  ctx.translate(start.x, start.y);
  ctx.rotate(startAngle + Math.PI / 2);
  for (let i = -TRACK_HALF_WIDTH; i < TRACK_HALF_WIDTH; i += 8) {
    ctx.fillStyle = ((i / 8) | 0) % 2 === 0 ? '#fff' : '#222';
    ctx.fillRect(i, -3, 8, 6);
  }
  ctx.restore();

  if (!snapshot) return;

  // Item boxes
  for (const item of snapshot.items) {
    if (!item.active) continue;
    const pulse = 1 + Math.sin(nowMs / 200) * 0.15;
    ctx.save();
    ctx.translate(item.x, item.y);
    ctx.rotate(nowMs / 400);
    ctx.scale(pulse, pulse);
    ctx.fillStyle = 'rgba(255,217,59,0.18)';
    ctx.strokeStyle = '#ffd93b';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.rect(-10, -10, 20, 20);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#ffd93b';
    ctx.font = 'bold 12px monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('?', 0, 1);
    ctx.restore();
  }

  // Banana peels
  for (const peel of snapshot.peels) {
    ctx.save();
    ctx.translate(peel.x, peel.y);
    ctx.fillStyle = '#ffd93b';
    ctx.beginPath();
    ctx.ellipse(0, 0, 7, 4, Math.PI / 4, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(0,0,0,0.4)';
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.restore();
  }

  // Karts (draw local player last so they appear on top)
  const sortedKarts = [...snapshot.karts].sort((a, b) => {
    const aLocal = localUserId !== null && a.userId === localUserId ? 1 : 0;
    const bLocal = localUserId !== null && b.userId === localUserId ? 1 : 0;
    return aLocal - bLocal;
  });

  for (const k of sortedKarts) {
    const isLocal = localUserId !== null && k.userId === localUserId;
    const boost = k.bu > snapshot.t;
    const isHit = k.hu > snapshot.t;

    ctx.save();
    ctx.translate(k.x, k.y);
    ctx.rotate(k.a);

    if (k.lp) {
      ctx.strokeStyle = 'rgba(59,176,255,0.65)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.ellipse(-4, 0, 14, 10, 0, 0, Math.PI * 2);
      ctx.stroke();
    }

    if (boost) {
      ctx.fillStyle = 'rgba(255,217,59,0.55)';
      ctx.beginPath();
      ctx.ellipse(-14, 0, 12, 5, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    // Kart body
    ctx.fillStyle = k.color;
    ctx.strokeStyle = isLocal ? '#ffffff' : 'rgba(0,0,0,0.45)';
    ctx.lineWidth = isLocal ? 2 : 1.5;
    ctx.beginPath();
    ctx.rect(-8, -6, 16, 12);
    ctx.fill();
    ctx.stroke();

    // Windshield
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    ctx.fillRect(2, -4, 4, 8);

    // Wheels
    ctx.fillStyle = '#111';
    ctx.fillRect(-8, -8, 4, 2);
    ctx.fillRect(-8, 6, 4, 2);
    ctx.fillRect(4, -8, 4, 2);
    ctx.fillRect(4, 6, 4, 2);

    if (isHit) {
      ctx.strokeStyle = '#ff3b3b';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(0, 0, 12 + Math.sin(nowMs / 80) * 2, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.restore();

    // Name tag + local player pointer
    ctx.save();
    ctx.translate(k.x, k.y - 17);
    ctx.font = 'bold 9px monospace';
    ctx.textAlign = 'center';
    const label = isLocal ? `▼ ${k.name}` : k.name;
    ctx.fillStyle = 'rgba(0,0,0,0.75)';
    ctx.fillText(label, 0.7, 0.7);
    ctx.fillStyle = isLocal ? '#ffd93b' : k.isBot ? 'rgba(255,255,255,0.62)' : '#ffffff';
    ctx.fillText(label, 0, 0);
    ctx.restore();
  }

  // Final lap siren flash border
  if (nowMs < sirenActiveUntilMs) {
    const alpha = 0.28 + Math.sin(nowMs / 90) * 0.2;
    ctx.strokeStyle = `rgba(255, 59, 59, ${Math.max(0.08, alpha)})`;
    ctx.lineWidth = 10;
    ctx.strokeRect(5, 5, TRACK_W - 10, TRACK_H - 10);
  }

  // Countdown overlay
  if (countdownNum !== null && countdownNum > 0) {
    ctx.fillStyle = 'rgba(0,0,0,0.52)';
    ctx.fillRect(0, 0, TRACK_W, TRACK_H);
    ctx.fillStyle = '#ffd93b';
    ctx.font = 'bold 132px "Audiowide", monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(String(countdownNum), TRACK_W / 2, TRACK_H / 2);
  }
}
