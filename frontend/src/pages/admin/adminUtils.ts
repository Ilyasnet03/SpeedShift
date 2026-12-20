

export type Period = 'today' | 'last90' | 'month' | 'year' | 'custom';

export const localDay = (date: Date) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;

export const periodRange = (period: Period, customFrom: string, customTo: string) => {
  const now = new Date();
  const today = localDay(now);
  if (period === 'today') return { from: today, to: today };
  if (period === 'last90') {
    const start = new Date(now);
    start.setDate(start.getDate() - 89);
    return { from: localDay(start), to: today };
  }
  if (period === 'month') return { from: localDay(new Date(now.getFullYear(), now.getMonth(), 1)), to: today };
  if (period === 'year') return { from: `${now.getFullYear()}-01-01`, to: today };
  return { from: customFrom || today, to: customTo || today };
};

export const formatDuration = (seconds: number) => {
  const minutes = Math.floor(seconds / 60);
  if (minutes >= 60) return `${Math.floor(minutes / 60)} h ${String(minutes % 60).padStart(2, '0')} min`;
  return minutes > 0 ? `${minutes} min ${String(seconds % 60).padStart(2, '0')} s` : `${seconds} s`;
};
