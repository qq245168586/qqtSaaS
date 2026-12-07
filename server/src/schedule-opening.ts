import { z } from 'zod';
export const openingBalanceSchema = z
  .object({
    start_month: z.string().regex(/^20\d{2}-(0[1-9]|1[0-2])$/),
    rest_days: z.number().int().min(0).max(3650),
    balance_minutes: z.number().int().min(-600000).max(600000),
    note: z.string().trim().min(1, '请填写期初结余来源或说明').max(500),
    version: z.number().int().min(0).max(2147483646),
  })
  .strict();
export interface OpeningBalance {
  employee_id: string;
  start_month: string;
  rest_days: number;
  balance_minutes: number;
  note: string;
  version: number;
}
