export function monthsUntil(maturityDate: string): { unit: 'month' | 'day'; n: number } {
  const now = Date.now();
  const target = new Date(maturityDate).getTime();
  const days = Math.ceil((target - now) / (1000 * 60 * 60 * 24));
  const months = days / 30;
  if (months >= 1) return { unit: 'month', n: Math.floor(months) };
  return { unit: 'day', n: Math.max(0, days) };
}
