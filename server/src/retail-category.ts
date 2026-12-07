/** 茶歇订单可能包含蛋糕，明确茶歇时优先归为茶歇。 */
export function retailCategoryName(text: string): '茶歇' | '定制蛋糕' | null {
  const normalized = text.normalize('NFKC');
  if (/茶歇|茶切|茶鞋|查鞋/u.test(normalized)) return '茶歇';
  if (/蛋糕/u.test(normalized)) return '定制蛋糕';
  return null;
}
