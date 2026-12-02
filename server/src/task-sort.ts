import { z } from 'zod';
import { statuses } from './validation';

// SQL identifiers and directions come only from these whitelists.
export function taskOrderBy(query: Record<string, unknown>): string {
  const field = z
    .enum(['sequence', 'created_at', 'expected_delivery_at', 'status'])
    .default('created_at')
    .parse(query.sort_by);
  const direction = z.enum(['asc', 'desc']).default('desc').parse(query.sort_order).toUpperCase();
  if (field === 'status') {
    const rank = `CASE t.status ${statuses.map((status, index) => `WHEN '${status}' THEN ${index}`).join(' ')} ELSE ${statuses.length} END`;
    return `${rank} ${direction},t.created_at ${direction},t.id ${direction}`;
  }
  if (field === 'expected_delivery_at')
    return `CASE WHEN t.expected_delivery_at IS NULL THEN 1 ELSE 0 END ASC,t.expected_delivery_at ${direction},t.created_at ${direction},t.id ${direction}`;
  return `t.created_at ${direction},t.id ${direction}`;
}
