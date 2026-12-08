import type { MigrationInterface, QueryRunner } from 'typeorm';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
export class ChannelCatalog1796605200000 implements MigrationInterface {
  async up(q: QueryRunner): Promise<void> {
    if (await q.hasTable('order_channel_catalog')) return;
    const sql = readFileSync(join(__dirname, 'schema.sql'), 'utf8')
      .split(';')
      .find((s) => s.includes('CREATE TABLE `order_channel_catalog`'));
    if (!sql) throw new Error('渠道目录表定义缺失');
    await q.query(sql);
  }
  async down(): Promise<void> {
    throw new Error('渠道目录含业务配置，不自动删表');
  }
}
