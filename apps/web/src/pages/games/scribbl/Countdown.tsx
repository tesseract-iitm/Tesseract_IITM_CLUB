import { useEffect, useState } from 'react';

const secondsUntil = (endsAt: number) => Math.max(0, Math.ceil((endsAt - Date.now()) / 1000));

// Mount with key={endsAt} so a new deadline starts from the right value.
export function Countdown({ endsAt }: { endsAt: number }) {
  const [seconds, setSeconds] = useState(() => secondsUntil(endsAt));

  useEffect(() => {
    const timer = setInterval(() => setSeconds(secondsUntil(endsAt)), 250);
    return () => clearInterval(timer);
  }, [endsAt]);

  return (
    <span className={`scribbl-timer lb-mono${seconds <= 10 ? ' is-low' : ''}`} role="timer" aria-label={`${seconds} seconds left`}>
      {seconds}s
    </span>
  );
}
