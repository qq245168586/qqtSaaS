import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { db, rows } from '../db';
import { retailCategoryName } from '../retail-category';

// Run without --apply to preview. Backups are private and remain on the business server.
async function main() {
  await db.initialize();
  try {
    const apply = process.argv.includes('--apply');
    const directory = process.env.CATEGORY_BACKUP_DIR;
    if (apply && !directory) throw new Error('CATEGORY_BACKUP_DIR is required');
    await db.transaction(async (m) => {
      const categories = await rows(
        'SELECT id,name FROM categories WHERE deleted_at IS NULL ORDER BY id',
        [],
        m,
      );
      for (const name of ['茶歇', '定制蛋糕'])
        if (categories.filter((c) => c.name === name).length !== 1)
          throw new Error('分类缺失或重复：' + name);
      const all = await rows(
        'SELECT id,title,product_summary,detail,category_id,order_amount,delivery_fee,updated_at FROM tasks WHERE deleted_at IS NULL ORDER BY id' +
          (apply ? ' FOR UPDATE' : ''),
        [],
        m,
      );
      const plan = all.flatMap((row) => {
        const primary = [row.title, row.product_summary].filter(Boolean).join('\n');
        const name = retailCategoryName(primary) ?? retailCategoryName(String(row.detail ?? ''));
        if (!name) return [];
        const categoryId = String(categories.find((c) => c.name === name)!.id);
        return String(row.category_id ?? '') === categoryId
          ? []
          : [{ before: row, categoryId, name }];
      });
      console.log(
        JSON.stringify({
          apply,
          total: all.length,
          changes: plan.length,
          byCategory: Object.fromEntries(
            ['茶歇', '定制蛋糕'].map((n) => [n, plan.filter((p) => p.name === n).length]),
          ),
          ids: plan.map((p) => ({
            id: String(p.before.id),
            from: p.before.category_id,
            to: p.name,
          })),
        }),
      );
      if (!apply) return;
      await mkdir(directory!, { recursive: true, mode: 0o700 });
      await writeFile(join(directory!, 'before.json'), JSON.stringify(plan, null, 2), {
        mode: 0o600,
        flag: 'wx',
      });
      for (const p of plan) {
        // Preserve original modified timestamp: only category changes in this repair.
        await m.query('UPDATE tasks SET category_id=?,updated_at=updated_at WHERE id=?', [
          p.categoryId,
          p.before.id,
        ]);
        const [saved] = await rows(
          'SELECT category_id,order_amount,delivery_fee FROM tasks WHERE id=?',
          [p.before.id],
          m,
        );
        if (
          String(saved.category_id) !== p.categoryId ||
          String(saved.order_amount) !== String(p.before.order_amount) ||
          String(saved.delivery_fee) !== String(p.before.delivery_fee)
        )
          throw new Error('分类或金额核对失败');
      }
      console.log('Verified classification and unchanged amounts for every updated record');
    });
  } finally {
    await db.destroy();
  }
}
void main().catch((e) => {
  console.error(e instanceof Error ? e.message : '修复失败');
  process.exitCode = 1;
});
