import { useEffect, useState } from 'react';

export function ElapsedTime({ startedAt }: { startedAt: number }) {
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    const interval = window.setInterval(() => setNow(Date.now()), 1000);

    return () => window.clearInterval(interval);
  }, []);

  const seconds = Math.max(0, Math.floor((now - startedAt) / 1000));
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.floor(seconds / 60) % 60;
  const remainder = seconds % 60;
  const clock = [minutes, remainder].map((part) => String(part).padStart(2, '0')).join(':');
  const text = hours > 0 ? `${hours}:${clock}` : clock;

  return <span className="text-xs text-muted-foreground tabular-nums">경과 {text}</span>;
}
