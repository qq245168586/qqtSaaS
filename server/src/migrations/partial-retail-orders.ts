import { MigrationInterface, QueryRunner } from 'typeorm';

/** Retail orders can be recorded before their department or employee is known. */
export class PartialRetailOrders1796227200000 implements MigrationInterface {
  async up(runner: QueryRunner): Promise<void> {
    await runner.query(
      'ALTER TABLE tasks MODIFY department_id BIGINT UNSIGNED NULL DEFAULT NULL, MODIFY assignee_employee_id BIGINT UNSIGNED NULL DEFAULT NULL',
    );
  }
  async down(): Promise<void> {
    throw new Error('保留待补齐订单，不能将已允许留空的字段恢复为必填。');
  }
}
