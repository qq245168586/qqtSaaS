import type { MigrationInterface, QueryRunner } from 'typeorm';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
export class ScheduleOpenings1796601600000 implements MigrationInterface {
  async up(q: QueryRunner): Promise<void> {
    const schema = readFileSync(join(__dirname, 'schema.sql'), 'utf8');
    for (const table of ['employee_schedule_openings', 'employee_schedule_opening_audit']) {
      if (await q.hasTable(table)) continue;
      const statement = schema.split(';').find((s) => s.includes('CREATE TABLE `' + table + '`'));
      if (!statement) throw new Error('期初结余迁移缺少表定义');
      await q.query(statement);
    }
  }
  async down(): Promise<void> {
    throw new Error('期初结余含业务记录，不可自动删表');
  }
}
