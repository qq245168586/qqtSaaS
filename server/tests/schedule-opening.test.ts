import assert from 'node:assert/strict';
import { test } from 'node:test';
import { scheduleBalances } from '../src/employee-schedules';
import { restBalances } from '../src/employee-rest';
import { openingBalanceSchema, type OpeningBalance } from '../src/schedule-opening';
const initial: OpeningBalance = {
  employee_id: '1',
  start_month: '2026-12',
  rest_days: 3,
  balance_minutes: -120,
  version: 1,
  note: '旧记录',
};
const entry = (date: string, overtime: number, off: number) => ({
  employee_id: '1',
  work_date: date,
  overtime_minutes: overtime,
  timeoff_minutes: off,
  shift_kind: 'work',
});
test('期初调休负数可被加班抵扣，旧排班不重复计算，未来仅作计划', () => {
  const entries = [
    entry('2026-11-30', 600, 0),
    entry('2026-12-02', 180, 0),
    entry('2026-12-08', 0, 60),
  ];
  const b = scheduleBalances(['1'], entries, '2026-12', '2026-12-07', [initial])[0];
  assert.equal(b.opening_minutes, -120);
  assert.equal(b.balance_minutes, 60);
  assert.equal(b.planned_net_minutes, -60);
  assert.equal(
    scheduleBalances(['1'], entries, '2027-01', '2027-01-01', [initial])[0].opening_minutes,
    0,
  );
  assert.equal(
    scheduleBalances(['1'], entries, '2026-11', '2026-12-07', [initial])[0].balance_minutes,
    600,
  );
  assert.equal(
    scheduleBalances(['2'], entries, '2026-12', '2026-12-07', [initial])[0].balance_minutes,
    0,
  );
});
test('例休期初只计一次，加本月额度，跨年结转，未来不提前扣减', () => {
  const e = [
    {
      id: '1',
      rest_start_month: initial.start_month,
      initial_rest_days: initial.rest_days,
      left_on: null,
    },
  ];
  const r = (date: string) => ({ ...entry(date, 0, 0), shift_kind: 'rest' });
  const entries = [r('2026-11-01'), r('2026-12-02'), r('2026-12-10')];
  const b = restBalances(e, entries, '2026-12', '2026-12-07')[0];
  assert.equal(b.opening_days, 3);
  assert.equal(b.unused_days, 6);
  assert.equal(b.planned_unused_days, 5);
  assert.equal(restBalances(e, entries, '2027-01', '2027-01-01')[0].opening_days, 5);
  assert.equal(restBalances(e, entries, '2026-11', '2026-12-07')[0].unused_days, 0);
});
test('期初校验允许负调休、拒绝负例休与无说明', () => {
  const { employee_id: _, ...v } = initial;
  assert(openingBalanceSchema.safeParse(v).success);
  for (const extra of [
    { rest_days: -1 },
    { rest_days: 0.5 },
    { balance_minutes: 0.5 },
    { note: ' ' },
    { start_month: '2026-13' },
  ])
    assert(!openingBalanceSchema.safeParse({ ...v, ...extra }).success);
});
