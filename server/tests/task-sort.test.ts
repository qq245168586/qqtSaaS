import test from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { taskOrderBy } from '../src/task-sort';

test('单列排序：跨页、同时间稳定顺序、空交付日期末尾及状态业务顺序', () => {
  const db = new DatabaseSync(':memory:');
  try {
    db.exec(`CREATE TABLE tasks(id INTEGER,created_at TEXT,expected_delivery_at TEXT,status TEXT);
      INSERT INTO tasks VALUES(1,'2026-12-01 10:00','2026-12-03 09:00','delivered'),
      (2,'2026-12-01 11:00','2026-12-02 09:00','todo'),
      (3,'2026-12-01 11:00',NULL,'canceled'),
      (4,'2026-12-01 11:00','2026-12-02 09:00','doing');`);
    const ids = (sort_by: string, sort_order: string, page = 1, size = 4) =>
      db
        .prepare(
          `SELECT id FROM tasks t ORDER BY ${taskOrderBy({ sort_by, sort_order })} LIMIT ? OFFSET ?`,
        )
        .all(size, (page - 1) * size)
        .map((r) => r.id);
    assert.deepEqual(ids('sequence', 'asc'), [1, 2, 3, 4]);
    assert.deepEqual(ids('created_at', 'desc'), [4, 3, 2, 1]);
    assert.deepEqual(ids('expected_delivery_at', 'asc'), [2, 4, 1, 3]);
    assert.deepEqual(ids('expected_delivery_at', 'desc'), [1, 4, 2, 3]);
    assert.deepEqual(ids('expected_delivery_at', 'asc', 2, 2), [1, 3]);
    assert.deepEqual(ids('status', 'asc'), [2, 4, 1, 3]);
    assert.deepEqual(ids('status', 'desc'), [3, 1, 4, 2]);
    assert.equal(taskOrderBy({}), 't.created_at DESC,t.id DESC');
    assert.throws(() => taskOrderBy({ sort_by: 'created_at; DROP TABLE tasks' }));
    assert.throws(() => taskOrderBy({ sort_order: 'desc, id' }));
  } finally {
    db.close();
  }
});
