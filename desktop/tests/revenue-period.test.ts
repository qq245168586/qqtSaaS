import assert from 'node:assert/strict';
import test from 'node:test';
import { revenueRange } from '../src/revenue-period';

const custom = { start: '2026-01-02', end: '2026-02-03' };
test('上月覆盖完整自然月，正确处理跨年和闰年', () => {
  assert.deepEqual(revenueRange('last-month', '2026-01-15', custom), {
    start: '2025-12-01',
    end: '2025-12-31',
  });
  assert.deepEqual(revenueRange('last-month', '2028-03-01', custom), {
    start: '2028-02-01',
    end: '2028-02-29',
  });
});
test('近三个月截至今天，月末不足同日时取目标月末', () => {
  assert.deepEqual(revenueRange('three-months', '2026-12-07', custom), {
    start: '2026-09-07',
    end: '2026-12-07',
  });
  assert.deepEqual(revenueRange('three-months', '2026-05-31', custom), {
    start: '2026-02-28',
    end: '2026-05-31',
  });
  assert.deepEqual(revenueRange('three-months', '2028-05-31', custom), {
    start: '2028-02-29',
    end: '2028-05-31',
  });
  assert.deepEqual(revenueRange('three-months', '2026-01-15', custom), {
    start: '2025-10-15',
    end: '2026-01-15',
  });
});
test('保留本月、今年、全部和自定义日期', () => {
  assert.deepEqual(revenueRange('month', '2026-12-07', custom), {
    start: '2026-12-01',
    end: '2026-12-31',
  });
  assert.deepEqual(revenueRange('year', '2026-12-07', custom), {
    start: '2026-01-01',
    end: '2026-12-31',
  });
  assert.equal(revenueRange('all', '2026-12-07', custom), null);
  assert.deepEqual(revenueRange('custom', '2026-12-07', custom), custom);
});
