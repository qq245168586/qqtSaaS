import { useCallback, useEffect, useRef, useState } from 'react';
import { Alert, Button, Input, Space, Table, message } from 'antd';
import { z } from 'zod';
import { api, errorText, isOffline } from './api';
const catalogSchema = z.object({
  items: z.array(
    z.object({
      name: z.string(),
      enabled: z.boolean(),
      usage_count: z.number(),
      last_used_at: z.string(),
      version: z.number().int(),
    }),
  ),
});
type Channel = z.infer<typeof catalogSchema>['items'][number];
export function OrderChannelManagement() {
  const [items, setItems] = useState<Channel[]>([]);
  const [name, setName] = useState('');
  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const lock = useRef(false);
  const load = useCallback(async () => {
    setLoading(true);
    try {
      const result = await api('GET', '/tasks/order-channels/manage', catalogSchema);
      setItems(result.items);
      setError('');
    } catch (e) {
      setError(errorText(e));
    } finally {
      setLoading(false);
    }
  }, []);
  useEffect(() => {
    void load();
  }, [load]);
  async function save(value: string, enabled: boolean, version: number) {
    if (lock.current || isOffline()) return;
    lock.current = true;
    setBusy(true);
    try {
      const result = await api('PUT', '/tasks/order-channels/manage', catalogSchema, {
        name: value.trim(),
        enabled,
        version,
      });
      setItems(result.items);
      setError('');
      setName('');
      void message.success(enabled ? '渠道已启用' : '渠道已停用，历史订单保留');
    } catch (e) {
      setError(errorText(e));
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }
  function add() {
    const trimmed = name.trim();
    if (!trimmed) return;
    const existing = items.find((i) => i.name === trimmed);
    if (existing?.enabled) {
      void message.info('该渠道已存在');
      return;
    }
    void save(trimmed, true, existing?.version ?? 0);
  }
  return (
    <>
      <div className="page-heading">
        <div>
          <h1>下单渠道</h1>
          <p>统一管理零售下单来源，常用渠道按历史订单频次优先推荐。</p>
        </div>
        <Button onClick={() => void load()} loading={loading} disabled={busy}>
          刷新
        </Button>
      </div>
      <p className="secondary">
        停用后不再出现在新订单的推荐选项中，历史订单和统计不变；可随时重新启用。订单内仍可自由输入新渠道，保存后自动学习。
      </p>
      {error && <Alert type="error" showIcon message={error} />}
      <Space style={{ marginBottom: 16 }}>
        <Input
          aria-label="新增渠道名称"
          placeholder="输入渠道名称，例如支付宝、闲鱼"
          maxLength={50}
          value={name}
          onChange={(e) => setName(e.target.value)}
          onPressEnter={add}
          disabled={busy || loading}
          style={{ width: 320 }}
        />
        <Button
          type="primary"
          onClick={add}
          loading={busy}
          disabled={!name.trim() || loading || isOffline()}
        >
          添加渠道
        </Button>
      </Space>
      <Table<Channel>
        rowKey="name"
        size="small"
        loading={loading}
        dataSource={items}
        pagination={false}
        columns={[
          { title: '渠道名称', dataIndex: 'name' },
          { title: '状态', render: (_, row) => (row.enabled ? '启用' : '停用') },
          { title: '历史订单数', dataIndex: 'usage_count' },
          {
            title: '操作',
            render: (_, row) => (
              <Button
                type="link"
                disabled={busy || isOffline()}
                onClick={() => void save(row.name, !row.enabled, row.version)}
              >
                {row.enabled ? '停用' : '启用'}
              </Button>
            ),
          },
        ]}
      />
    </>
  );
}
