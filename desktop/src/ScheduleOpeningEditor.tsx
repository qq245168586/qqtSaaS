import { useRef, useState } from 'react';
import { Alert, Form, Input, InputNumber, Modal, message } from 'antd';
import { api, errorText, isOffline } from './api';
import { scheduleOpeningSchema, type ScheduleOpening } from './schedules-model';

export function ScheduleOpeningEditor({
  employeeId,
  employeeName,
  initial,
  today,
  onCancel,
  onSaved,
}: {
  employeeId: string;
  employeeName: string;
  initial?: ScheduleOpening;
  today: string;
  onCancel: () => void;
  onSaved: () => void;
}) {
  const [form] = Form.useForm<{
    start_month: string;
    rest_days: number;
    hours: number;
    note: string;
  }>();
  const [busy, setBusy] = useState(false);
  const lock = useRef(false);
  async function save() {
    if (lock.current || isOffline()) return;
    lock.current = true;
    setBusy(true);
    try {
      const values = await form.validateFields();
      await api('PUT', `/employee-schedules/opening/${employeeId}`, scheduleOpeningSchema, {
        start_month: values.start_month,
        rest_days: values.rest_days,
        balance_minutes: Math.round(values.hours * 60),
        note: values.note,
        version: initial?.version ?? 0,
      });
      void message.success('期初结余已保存');
      onSaved();
    } catch (e) {
      if (!(e && typeof e === 'object' && 'errorFields' in e)) void message.error(errorText(e));
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }
  return (
    <Modal
      open
      title={`${employeeName} · 期初结余`}
      width={540}
      onCancel={onCancel}
      onOk={() => void save()}
      okText="保存期初结余"
      confirmLoading={busy}
      closable={!busy}
      maskClosable={false}
      cancelButtonProps={{ disabled: busy }}
      okButtonProps={{ disabled: isOffline() }}
    >
      <Alert
        type="info"
        message="填写起算月 1 日之前的结余"
        description="起算月份之前的余额以这里为准，不重复累计旧排班；起算月起按排班继续累计，例休每月另加 4 天。修改会重新计算后续结余，请勿填写当前总余额。"
      />
      <Form
        form={form}
        layout="vertical"
        disabled={busy}
        style={{ marginTop: 16 }}
        initialValues={{
          start_month: initial?.start_month ?? today.slice(0, 7),
          rest_days: initial?.rest_days ?? 0,
          hours: initial ? initial.balance_minutes / 60 : 0,
          note: initial?.note ?? '',
        }}
      >
        <Form.Item
          name="start_month"
          label="起算月份"
          rules={[
            { required: true, message: '请选择起算月份' },
            {
              validator: (_, value: string) =>
                /^20\d{2}-(0[1-9]|1[0-2])$/.test(value) && value <= today.slice(0, 7)
                  ? Promise.resolve()
                  : Promise.reject(new Error('起算月份不能晚于本月')),
            },
          ]}
        >
          <Input type="month" min="2000-01" max={today.slice(0, 7)} />
        </Form.Item>
        <Form.Item
          name="rest_days"
          label="例休结余（天）"
          rules={[{ required: true, message: '请填写例休结余' }]}
        >
          <InputNumber min={0} max={3650} precision={0} style={{ width: '100%' }} />
        </Form.Item>
        <Form.Item
          name="hours"
          label="加班／调休结余（小时）"
          extra="正数表示还可调休，负数表示已提前调休；按分钟保存。"
          rules={[{ required: true, message: '请填写调休结余' }]}
        >
          <InputNumber min={-10000} max={10000} step={0.5} style={{ width: '100%' }} />
        </Form.Item>
        <Form.Item
          name="note"
          label="结余来源／说明"
          rules={[{ required: true, whitespace: true, message: '请填写结余来源或说明' }]}
        >
          <Input.TextArea maxLength={500} placeholder="例如：上线前的纸质排班记录结余" rows={2} />
        </Form.Item>
      </Form>
    </Modal>
  );
}
