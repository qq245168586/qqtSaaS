import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { EntityManager } from 'typeorm';
import { TaskController } from '../src/tasks';
import { db, type Row } from '../src/db';
import type { AuthRequest } from '../src/auth';
import { aiDraftSchema, aiSystemPrompt } from '../src/ai-draft';

test('空订单通过真实创建控制器，缺失人员不查外键，并可再次补充和清空', async (t) => {
  const controller = new TaskController();
  const req = {
    user: { id: '1', company_id: '1', company_code: 'tmy', role: 'boss' },
  } as AuthRequest;
  let record: Row = {};
  t.mock.method(db, 'transaction', async (cb: (m: EntityManager) => Promise<unknown>) =>
    cb(db.manager),
  );
  t.mock.method(db.manager, 'query', async (sql: string, params: unknown[] = []) => {
    if (sql.startsWith('INSERT INTO `tasks`')) {
      const names = [...sql.split('VALUES')[0].matchAll(/`([^`]+)`/g)].slice(1).map((m) => m[1]);
      record = Object.fromEntries(names.map((name, i) => [name, params[i]]));
      return { insertId: '42' };
    }
    if (sql.includes('FROM tasks WHERE id=')) return [{ ...record, id: '42' }];
    if (sql.startsWith('UPDATE `tasks`')) {
      const names = [...sql.matchAll(/`([^`]+)`=\?/g)].map((m) => m[1]);
      names.forEach((name, i) => {
        record[name] = params[i];
      });
      return {};
    }
    if (sql.includes('company_choice_samples')) return [];
    if (sql.includes('FROM order_channel_catalog')) return [];
    if (sql.includes('GROUP BY TRIM(order_channel)')) return [];
    if (sql.startsWith('UPDATE task_images')) return {};
    throw new Error(`Unexpected query: ${sql}`);
  });
  t.mock.method(controller, 'get', async () => ({ ...record, id: '42' }));
  const created = await controller.create(req, {});
  assert.equal(created.title, '');
  for (const name of [
    'department_id',
    'assignee_employee_id',
    'order_taker_employee_id',
    'expected_delivery_at',
  ])
    assert.equal(created[name], null);
  assert.equal(created.order_amount, undefined);
  await controller.edit(req, '42', {
    title: '后来补充',
    order_amount: '120',
    expected_delivery_at: '2026-12-05 09:00',
  });
  assert.equal(record.title, '后来补充');
  assert.equal(record.order_amount, '120.00');
  await controller.edit(req, '42', { title: '', order_amount: null });
  assert.equal(record.title, '');
  assert.equal(record.order_amount, null);
  assert.equal(record.expected_delivery_at, null);
});

test('AI信息不足允许空标题和空日期，提示词不要求补齐后才能创建', () => {
  assert.equal(aiDraftSchema.parse({ title: null }).title, '');
  assert.equal(aiDraftSchema.parse({}).expected_delivery_at, null);
  assert.match(aiSystemPrompt('2026-12-02 12:00', [], []), /允许先创建再逐步补齐/);
});
