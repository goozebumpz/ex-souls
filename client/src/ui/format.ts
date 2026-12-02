/** Длительность для интерфейса: 1:05:09 или 12:30. */
export function formatDuration(ms: number): string {
  const total = Math.max(0, Math.ceil(ms / 1000));
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  const pad = (n: number) => String(n).padStart(2, '0');
  return h > 0 ? `${h}:${pad(m)}:${pad(s)}` : `${m}:${pad(s)}`;
}

/** Долгий срок: «2 д 5 ч», меньше суток — как formatDuration. */
export function formatLongDuration(ms: number): string {
  const hours = Math.floor(ms / 3_600_000);
  if (hours < 24) return formatDuration(ms);
  const d = Math.floor(hours / 24);
  const h = hours % 24;
  return h > 0 ? `${d} д ${h} ч` : `${d} д`;
}
