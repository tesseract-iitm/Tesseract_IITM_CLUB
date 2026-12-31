export interface LoggedStroke {
  // Segments drawn in one pen movement share an id, so undo can remove them together.
  strokeId: number;
  from: { x: number; y: number };
  to: { x: number; y: number };
  color: string;
  size: number;
  erase?: boolean;
}

// Covers a long, busy round, so a rejoining player gets the whole drawing.
export const MAX_LOGGED_STROKES = 8000;

// Keeps the newest segments when the cap is exceeded.
export function appendToStrokeLog(log: LoggedStroke[], strokes: LoggedStroke[], max = MAX_LOGGED_STROKES): LoggedStroke[] {
  const combined = log.concat(strokes);
  return combined.length > max ? combined.slice(combined.length - max) : combined;
}

export function removeStroke(log: LoggedStroke[], strokeId: number): LoggedStroke[] {
  return log.filter((segment) => segment.strokeId !== strokeId);
}
