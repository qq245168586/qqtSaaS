import { _electron as electron } from 'playwright-core';
import { createServer } from 'node:http';
import { mkdtemp, writeFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { taskSchema as serverTaskSchema } from '../../server/src/validation';
import { taskSchema, type Task } from '../src/contracts';
import { cellPatch, retailCellSchema } from '../../server/src/retail-cell';

const profile = await mkdtemp(path.join(tmpdir(), 'qqt-retail-inline-'));
const tasks = [
  {
    id: '1',
    title: '抹茶巴斯克',
    order_taker_employee_id: '11',
    assignee_employee_id: '21',
    entry_progress: 'not_entered',
    order_amount: '100.00',
  },
  {
    id: '2',
    title: '薄荷蛋糕',
    order_taker_employee_id: '12',
    assignee_employee_id: '21',
    entry_progress: 'entered',
    order_amount: '200.00',
  },
].map((task) => ({
  ...task,
  content: '隔离测试',
  product_summary: '抹茶蛋糕',
  delivery_address: '测试地址',
  note: '',
  delivery_fee: '0.00',
  status: 'delivered',
  priority: 'normal',
  task_type: 'order',
  department_id: '1',
  expected_delivery_at: '2026-11-19 15:00',
}));
const employees = [
  { id: '11', name: '测试接单甲', department_id: '1' },
  { id: '12', name: '测试接单乙', department_id: '1' },
  { id: '21', name: '测试负责人', department_id: '1' },
];
let writes = 0,
  failNext = false;
let aiRequests = 0;
const sortQueries: string[] = [];
const created: unknown[] = [];
const quickRows: Task[] = [];
let failCreate = false;
const server = createServer(async (req, res) => {
  const url = new URL(req.url ?? '/', 'http://localhost');
  let data: unknown = { items: [], total: 0, page: 1, page_size: 100 };
  let code = 0,
    message = 'ok';
  try {
    if (url.pathname === '/api/auth/access-mode') data = { public_access: true };
    if (url.pathname === '/api/auth/enter')
      data = {
        access_token: 'isolated',
        user: {
          id: '1',
          company_id: '1',
          company_code: 'tmy',
          username: 'test',
          real_name: '测试',
          role: 'boss',
          must_change_password: false,
          public_access: true,
        },
      };
    if (url.pathname === '/api/employees')
      data = { items: employees, total: employees.length, page: 1, page_size: 100 };
    if (url.pathname === '/api/departments')
      data = { items: [{ id: '1', name: '测试部门' }], total: 1, page: 1, page_size: 100 };
    if (url.pathname === '/api/todos/reminders')
      data = { overdue_count: 0, server_now: '2026-11-27 09:00:00' };
    if (url.pathname === '/api/ai/assistant/parse') {
      const chunks: Buffer[] = [];
      for await (const chunk of req) chunks.push(Buffer.from(chunk));
      assert.deepEqual(JSON.parse(Buffer.concat(chunks).toString()), {
        text: '明天下午送一个抹茶蛋糕',
        module: 'retail',
        supported_modules: ['retail'],
      });
      aiRequests++;
      data = {
        clarification: '',
        items: [
          {
            module: 'retail',
            source_text: '明天下午送一个抹茶蛋糕',
            warnings: [],
            value: {
              ...tasks[0],
              title: '',
              product_summary: '',
              order_amount: null,
              expected_delivery_at: null,
              department_id: null,
              order_taker_employee_id: null,
              status: 'todo',
            },
          },
        ],
      };
    }
    if (url.pathname === '/api/tasks') {
      sortQueries.push(`${url.searchParams.get('sort_by')}:${url.searchParams.get('sort_order')}`);
      data = {
        items: [...quickRows, ...tasks],
        total: tasks.length + quickRows.length,
        total_amount: tasks.reduce((sum, t) => sum + Number(t.order_amount), 0),
        page: 1,
        page_size: 20,
      };
    }
    if (req.method === 'POST' && url.pathname === '/api/tasks') {
      const chunks: Buffer[] = [];
      for await (const chunk of req) chunks.push(Buffer.from(chunk));
      if (failCreate) {
        failCreate = false;
        throw new Error('模拟新建失败');
      }
      const { company_code, ...body } = JSON.parse(Buffer.concat(chunks).toString());
      const value = serverTaskSchema.parse(body);
      created.push(value);
      data = {
        ...value,
        id: String(100 + created.length),
        company_code,
        created_at: '2026-12-02 20:00:00',
      };
      if (created.length > 1) quickRows.unshift(taskSchema.parse(data));
    }
    if (url.pathname === '/api/tasks/1') data = tasks[0];
    if (req.method === 'PATCH' && /^\/api\/tasks\/\d+\/cell$/.test(url.pathname)) {
      const target = [...tasks, ...quickRows].find((row) => row.id === url.pathname.split('/')[3]);
      assert(target);
      const chunks: Buffer[] = [];
      for await (const chunk of req) chunks.push(Buffer.from(chunk));
      if (failNext) {
        failNext = false;
        throw new Error('模拟网络中断，请重试');
      }
      const input = retailCellSchema.parse(JSON.parse(Buffer.concat(chunks).toString()));
      const patch = cellPatch(input, target);
      if ('detail' in patch) {
        patch.content = patch.detail;
        delete patch.detail;
      }
      if ('remark' in patch) {
        patch.note = patch.remark;
        delete patch.remark;
      }
      Object.assign(target, patch);
      writes++;
      data = target;
    }
  } catch (error) {
    res.statusCode = 503;
    code = 503;
    message = error instanceof Error ? error.message : 'failure';
    data = null;
  }
  res.setHeader('Content-Type', 'application/json');
  res.end(JSON.stringify({ code, message, data }));
});
server.listen(0, '127.0.0.1');
await once(server, 'listening');
const address = server.address();
assert(address && typeof address !== 'string');
await writeFile(
  path.join(profile, 'connection.json'),
  JSON.stringify(`http://127.0.0.1:${address.port}`),
);
const app = await electron.launch({
  args: ['.'],
  env: { ...process.env, TMY_PHASE2_TEST_DIR: profile },
});
try {
  const p = await app.firstWindow();
  p.setDefaultTimeout(15000);
  const errors: string[] = [];
  p.on('pageerror', (e) => errors.push(e.message));
  await p.getByRole('menuitem', { name: '零售', exact: true }).click();
  await p.getByRole('button', { name: 'AI 录入', exact: true }).click();
  await p.getByRole('textbox', { name: '零售AI输入', exact: true }).fill('明天下午送一个抹茶蛋糕');
  assert.equal(await p.getByLabel('AI识别模块').count(), 0);
  await p.getByRole('region', { name: '语音输入', exact: true }).waitFor();
  await p.getByRole('button', { name: '识别并预填', exact: true }).click();
  await p.getByRole('button', { name: '打开零售订单填写页', exact: true }).waitFor();
  assert.equal(aiRequests, 1);
  assert.equal(writes, 0, 'AI parsing does not create or modify orders');
  await p.getByRole('button', { name: '打开零售订单填写页', exact: true }).click();
  await p.getByRole('dialog').waitFor();
  assert.equal(await p.getByLabel('负责人', { exact: true }).count(), 0);
  await p.getByRole('dialog').getByRole('button', { name: '保存任务', exact: true }).click();
  await p.locator('.ant-modal').waitFor({ state: 'hidden' });
  assert.equal(created.length, 1, 'Incomplete AI draft is saved without mandatory fields');
  await p.getByRole('textbox', { name: '零售AI输入', exact: true }).waitFor();
  await p.locator('.ant-drawer-close').click();
  await p.getByRole('dialog').waitFor({ state: 'hidden' });
  await p.getByRole('button', { name: '创建时间排序，未排序', exact: true }).click();
  await p.getByRole('button', { name: '创建时间排序，当前正序', exact: true }).click();
  await p.getByRole('button', { name: '创建时间排序，当前倒序', exact: true }).waitFor();
  for (let i = 0; i < 100 && !sortQueries.includes('created_at:desc'); i++)
    await new Promise((resolve) => setTimeout(resolve, 50));
  assert(sortQueries.includes('created_at:desc'));
  await p.getByRole('button', { name: '抹茶巴斯克订单名称', exact: true }).click();
  assert.equal(await p.getByRole('dialog').count(), 0);
  await p.getByRole('textbox', { name: '抹茶巴斯克订单名称', exact: true }).fill('抹茶巴斯克已改');
  await p.getByRole('textbox', { name: '抹茶巴斯克订单名称', exact: true }).press('Enter');
  await p.getByRole('button', { name: '抹茶巴斯克已改订单名称', exact: true }).waitFor();
  assert.equal(writes, 1);
  await p.getByRole('button', { name: '抹茶巴斯克已改订单金额', exact: true }).click();
  const money = p.getByRole('textbox', { name: '抹茶巴斯克已改订单金额', exact: true });
  await money.fill('125.50');
  await money.press('Tab');
  await p.waitForFunction(() =>
    document.querySelector('[aria-label="任务汇总统计"]')?.textContent?.includes('325.50'),
  );
  assert.equal(writes, 2);
  assert.equal(
    await p
      .locator('.retail-plain-select')
      .first()
      .evaluate((e) => e === document.activeElement),
    true,
    'Tab moves to next editable cell',
  );
  await p.getByRole('button', { name: '撤销修改', exact: true }).click();
  await p.waitForFunction(() =>
    document.querySelector('[aria-label="任务汇总统计"]')?.textContent?.includes('300.00'),
  );
  assert.equal(writes, 3);
  assert.equal(tasks[0].title, '抹茶巴斯克已改');
  await p.getByRole('button', { name: '抹茶巴斯克已改订单名称', exact: true }).click();
  const title = p.getByRole('textbox', { name: '抹茶巴斯克已改订单名称', exact: true });
  await title.fill('不保存');
  await title.press('Escape');
  assert.equal(writes, 3);
  failNext = true;
  await p.getByRole('button', { name: '抹茶巴斯克已改订单名称', exact: true }).click();
  await title.fill('失败仍保留');
  await title.press('Enter');
  await p.getByRole('alert').filter({ hasText: '模拟网络中断' }).waitFor();
  assert.equal(await title.inputValue(), '失败仍保留');
  assert.equal(writes, 3);
  await p.getByRole('button', { name: '重试', exact: true }).click();
  await p.getByRole('button', { name: '失败仍保留订单名称', exact: true }).waitFor();
  assert.equal(writes, 4);
  await p.getByRole('button', { name: '展开运费', exact: true }).first().click();
  await p.getByRole('button', { name: '失败仍保留运费', exact: true }).click();
  const fee = p.getByRole('textbox', { name: '失败仍保留运费', exact: true });
  await fee.fill('5');
  await fee.press('Enter');
  await p.getByRole('button', { name: '失败仍保留运费', exact: true }).waitFor();
  assert.equal(tasks[0].delivery_fee, '5.00');
  assert.equal(tasks[0].order_amount, '100.00');
  await p.getByRole('button', { name: '失败仍保留运费', exact: true }).click();
  await fee.fill('');
  await fee.press('Enter');
  await p.getByRole('button', { name: '失败仍保留运费', exact: true }).waitFor();
  assert.equal(tasks[0].delivery_fee, '0.00');
  await p.getByRole('button', { name: '失败仍保留配送地址', exact: true }).click();
  const addr = p.getByRole('textbox', { name: '失败仍保留配送地址', exact: true });
  await addr.fill('新测试地址');
  await addr.press('Enter');
  await p.getByRole('button', { name: '失败仍保留配送地址', exact: true }).waitFor();
  assert.equal(tasks[0].delivery_address, '新测试地址');
  const grips = p.getByRole('separator', { name: '调整列宽' });
  await grips.nth(4).focus();
  await grips.nth(4).press('ArrowRight');
  await p.getByRole('button', { name: '缩小表格', exact: true }).click();
  assert.equal(await p.getByLabel('表格缩放比例').innerText(), '90%');
  assert.equal(
    await p.evaluate(
      () => JSON.parse(localStorage.getItem('retail-sheet-layout') ?? '{}').widths[4],
    ),
    421,
  );
  const aligned = await p.locator('.task-summary-table').evaluate((root) => {
    const heads = [...root.querySelectorAll('thead th')];
    const cells = [...root.querySelector('tbody tr.task-row')!.querySelectorAll('td')];
    return heads.every(
      (head, i) =>
        Math.abs(head.getBoundingClientRect().x - cells[i].getBoundingClientRect().x) < 2,
    );
  });
  assert(aligned, 'Resizing and zoom preserve header/body alignment');
  await p.getByRole('button', { name: '全屏编辑', exact: true }).click();
  await p.locator('.retail-sheet.is-fullscreen').waitFor();
  await p.getByRole('button', { name: '退出全屏', exact: true }).click();
  failCreate = true;
  await p.getByRole('button', { name: '手动新建', exact: true }).click();
  await p.getByText('新建失败：模拟新建失败', { exact: true }).waitFor();
  assert.equal(created.length, 1, 'Failed creation does not produce a row');
  assert.equal(await p.locator('.retail-order-form').count(), 0);
  await p.getByRole('button', { name: '手动新建', exact: true }).click({ clickCount: 2 });
  const newTitle = p.getByRole('textbox', { name: '订单名称', exact: true });
  await newTitle.waitFor();
  assert.equal(await newTitle.evaluate((node) => node === document.activeElement), true);
  assert.equal(await p.getByRole('dialog').count(), 0);
  assert.equal(await p.locator('.retail-order-form').count(), 0);
  assert.equal(created.length, 2, 'One click creates a blank row; rapid clicks do not duplicate');
  assert.equal(
    await p.getByRole('button', { name: '创建时间排序，当前倒序', exact: true }).count(),
    1,
  );
  await newTitle.fill('逐步补充的新订单');
  await newTitle.press('Enter');
  await p.getByRole('button', { name: '逐步补充的新订单订单名称', exact: true }).waitFor();
  assert.equal(quickRows[0].title, '逐步补充的新订单');
  await p.getByRole('button', { name: '逐步补充的新订单备注', exact: true }).click();
  const newNote = p.getByRole('textbox', { name: '逐步补充的新订单备注', exact: true });
  await newNote.fill('等客户确认口味');
  await newNote.press('Enter');
  await p.getByRole('button', { name: '逐步补充的新订单备注', exact: true }).waitFor();
  assert.equal(quickRows[0].note, '等客户确认口味');
  for (const entry of created) {
    const parsed = serverTaskSchema.parse(entry);
    assert.equal(parsed.title, '');
    assert.equal(parsed.department_id, null);
    assert.equal(parsed.assignee_employee_id, null);
    assert.equal(parsed.order_taker_employee_id, null);
    assert.equal(parsed.expected_delivery_at, null);
    assert(parsed.order_amount == null);
  }
  await p.screenshot({ path: '/tmp/qqt-retail-inline.png' });
  assert.deepEqual(errors, []);
  console.log(
    'PASS: inline edits, Tab/Enter/Esc, undo, failed input retained and retry, freight, detail, resize, zoom, fullscreen and inline form; isolated data only',
  );
} catch (error) {
  const p = await app.firstWindow();
  console.error('Alerts:', await p.getByRole('alert').allTextContents());
  await p.screenshot({ path: '/tmp/qqt-retail-inline-failure.png' });
  throw error;
} finally {
  await app.close();
  server.close();
  await rm(profile, { recursive: true, force: true });
}
