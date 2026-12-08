import { monthRange } from './unified-tasks';

export type RevenuePeriod = 'month' | 'last-month' | 'three-months' | 'year' | 'all' | 'custom';

export function revenueRange(
  period: RevenuePeriod,
  today: string,
  custom: { start: string; end: string },
) {
  const [year, month, day] = today.split('-').map(Number);
  switch (period) {
    case 'month':
      return monthRange(today.slice(0, 7));
    case 'last-month':
      return monthRange(new Date(Date.UTC(year, month - 2, 1)).toISOString().slice(0, 7));
    case 'three-months': {
      const target = new Date(Date.UTC(year, month - 4, 1));
      const targetMonth = target.toISOString().slice(0, 7);
      const lastDay = Number(monthRange(targetMonth).end.slice(-2));
      return {
        start: `${targetMonth}-${String(Math.min(day, lastDay)).padStart(2, '0')}`,
        end: today,
      };
    }
    case 'year':
      return { start: `${year}-01-01`, end: `${year}-12-31` };
    case 'custom':
      return custom;
    case 'all':
      return null;
  }
}
