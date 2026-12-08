import { ConflictException } from '@nestjs/common';
import { z } from 'zod';
import { EntityManager } from 'typeorm';
import { rows, db } from './db';
import type { User } from './auth';
import { companyFilter } from './company-scope';

export const DEFAULT_ORDER_CHANNELS = [
  '微信',
  '支付宝',
  '小程序',
  '小红书',
  '大众点评',
  '闲鱼',
] as const;
export interface ChannelUsage {
  name: string;
  usage_count: number;
  last_used_at: string;
}
export interface ManagedChannel {
  name: string;
  enabled: boolean;
  version: number;
}
export function rankChannels(usage: ChannelUsage[], catalog: ManagedChannel[] = []) {
  const merged = new Map<string, ChannelUsage>(
    DEFAULT_ORDER_CHANNELS.map((name) => [name, { name, usage_count: 0, last_used_at: '' }]),
  );
  for (const item of usage) {
    const name = item.name.trim();
    if (!name) continue;
    const previous = merged.get(name);
    merged.set(name, {
      name,
      usage_count: (previous?.usage_count ?? 0) + item.usage_count,
      last_used_at: [previous?.last_used_at ?? '', item.last_used_at].sort().at(-1)!,
    });
  }
  for (const item of catalog) {
    if (!item.enabled) merged.delete(item.name);
    else if (!merged.has(item.name))
      merged.set(item.name, { name: item.name, usage_count: 0, last_used_at: '' });
  }
  const items = [...merged.values()].sort(
    (a, b) => b.usage_count - a.usage_count || b.last_used_at.localeCompare(a.last_used_at),
  );
  return { default_channel: items[0]?.name ?? '', items };
}
async function usageChannels(
  user: User,
  manager: EntityManager = db.manager,
): Promise<ChannelUsage[]> {
  const scope = companyFilter(user);
  const params: unknown[] = [...scope.params];
  let filter = `${scope.sql} AND deleted_at IS NULL AND order_channel IS NOT NULL AND TRIM(order_channel)<>''`;
  if (user.role === 'employee') {
    filter += ' AND assignee_employee_id=?';
    params.push(user.employee_id ?? '0');
  }
  const usage = await rows(
    `SELECT TRIM(order_channel) name,COUNT(*) usage_count,MAX(updated_at) last_used_at FROM tasks WHERE ${filter} GROUP BY TRIM(order_channel) ORDER BY usage_count DESC,last_used_at DESC,name`,
    params,
    manager,
  );
  return usage.map((item) => ({
    name: String(item.name),
    usage_count: Number(item.usage_count),
    last_used_at: String(item.last_used_at ?? ''),
  }));
}

async function catalogChannels(manager: EntityManager = db.manager): Promise<ManagedChannel[]> {
  return (
    await rows('SELECT name,enabled,version FROM order_channel_catalog ORDER BY name', [], manager)
  ).map((r) => ({
    name: String(r.name),
    enabled: !!Number(r.enabled),
    version: Number(r.version),
  }));
}
export async function orderChannels(user: User, manager: EntityManager = db.manager) {
  return rankChannels(await usageChannels(user, manager), await catalogChannels(manager));
}
export async function manageOrderChannels(user: User) {
  const catalog = await catalogChannels();
  const all = rankChannels(
    await usageChannels(user),
    catalog.map((c) => ({ ...c, enabled: true })),
  );
  return {
    items: all.items.map((item) => ({
      ...item,
      enabled: catalog.find((c) => c.name === item.name)?.enabled ?? true,
      version: catalog.find((c) => c.name === item.name)?.version ?? 0,
    })),
  };
}
export const channelSettingSchema = z
  .object({
    name: z.string().trim().min(1).max(50),
    enabled: z.boolean(),
    version: z.number().int().min(0).max(2147483646),
  })
  .strict();
export async function saveOrderChannel(user: User, body: unknown) {
  const v = channelSettingSchema.parse(body);
  await db.transaction(async (m) => {
    const [old] = await rows(
      'SELECT name,version FROM order_channel_catalog WHERE name=? FOR UPDATE',
      [v.name],
      m,
    );
    if (Number(old?.version ?? 0) !== v.version)
      throw new ConflictException('渠道已被修改，请刷新后重试');
    if (old)
      await m.query(
        'UPDATE order_channel_catalog SET enabled=?,version=version+1,updated_by=? WHERE name=?',
        [v.enabled ? 1 : 0, user.id, v.name],
      );
    else
      await m.query(
        'INSERT INTO order_channel_catalog(name,enabled,version,updated_by) VALUES(?,?,1,?)',
        [v.name, v.enabled ? 1 : 0, user.id],
      );
  });
  return manageOrderChannels(user);
}
