import { useEffect, useState } from 'react';
import { useReducedMotion } from 'framer-motion';

const GLYPHS = '#/<>_*+=01X';
const STEP_MS = 28;

const scramble = (text: string, settled: number, frame: number) =>
  Array.from(text, (char, i) =>
    char === ' ' || i < settled ? char : GLYPHS[(i * 7 + frame * 3) % GLYPHS.length],
  ).join('');

/** Decodes the text left to right on mount. Give it a `key` to replay when the text changes. */
export function ScrambleText({ text }: { text: string }) {
  const reduceMotion = useReducedMotion();
  const [frame, setFrame] = useState(0);
  const settled = Math.floor(frame / 1.5);
  const done = reduceMotion || settled >= text.length;

  useEffect(() => {
    if (done) return;
    const timer = window.setInterval(() => setFrame((f) => f + 1), STEP_MS);
    return () => window.clearInterval(timer);
  }, [done]);

  return (
    <>
      <span className="sr-only">{text}</span>
      <span aria-hidden="true">{done ? text : scramble(text, settled, frame)}</span>
    </>
  );
}
