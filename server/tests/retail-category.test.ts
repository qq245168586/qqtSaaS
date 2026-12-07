import assert from 'node:assert/strict';
import { test } from 'node:test';
import { retailCategoryName } from '../src/retail-category';
import { matchCategoryCatalog } from '../src/ai-draft';
import { cellPatch } from '../src/retail-cell';
test('茶歇优先，固定口味蛋糕与定制蛋糕统一分类，未知商品不猜测', () => {
  for (const s of ['茶歇', '会议茶歇含蓝莓蛋糕', '茶切', '茶鞋'])
    assert.equal(retailCategoryName(s), '茶歇');
  for (const s of ['定制蛋糕', '6寸焙茶蛋糕', '薄荷柑橘生日蛋糕'])
    assert.equal(retailCategoryName(s), '定制蛋糕');
  assert.equal(retailCategoryName('吐司和意面'), null);
  const items = [
    { id: '1', name: '定制蛋糕' },
    { id: '2', name: '茶歇' },
  ];
  assert.equal(matchCategoryCatalog(items, null, 'tri', '六寸焙茶蛋糕送到门店'), '1');
  assert.equal(matchCategoryCatalog(items, '定制蛋糕', 'tri', '茶歇含蛋糕'), '2');
});
test('分类单格支持选择、清空及并发检查', () => {
  assert.deepEqual(
    cellPatch({ field: 'category_id', value: '2', previous: null }, { category_id: null }),
    { category_id: '2' },
  );
  assert.deepEqual(
    cellPatch({ field: 'category_id', value: null, previous: '2' }, { category_id: '2' }),
    { category_id: null },
  );
  assert.throws(() =>
    cellPatch({ field: 'category_id', value: '2', previous: null }, { category_id: '1' }),
  );
  assert.throws(() =>
    cellPatch({ field: 'category_id', value: 'invalid', previous: null }, { category_id: null }),
  );
});
