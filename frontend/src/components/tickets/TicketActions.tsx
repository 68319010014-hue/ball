import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Pencil, SlidersHorizontal } from 'lucide-react';
import { useState } from 'react';
import { ticketsApi, masterApi, usersApi } from '@/api/services';
import { Modal } from '@/components/ui/Modal';
import { useToast } from '@/components/ui/Toast';
import { errorMessage } from '@/lib/forms';
import { ACTION_LABEL, HOLD_REASON_LABEL, LEVEL_LABEL, PRIORITY_LABEL } from '@/lib/format';
import type { HoldReason, Level, Priority, TicketAction, TicketDetail } from '@/types/api';
import { useAuth } from '@/auth/AuthProvider';

type Dialog = TicketAction | 'priority' | 'edit' | null;

const DANGER: TicketAction[] = ['cancel', 'release'];
const PRIMARY: TicketAction[] = ['claim', 'start', 'resume', 'resolve', 'close'];

/** ปุ่มทั้งหมดที่ผู้ดูกดได้ — backend ส่ง allowedActions มาให้ (กฎอยู่ที่ backend ที่เดียว) */
export function TicketActions({ ticket }: { ticket: TicketDetail }) {
  const [dialog, setDialog] = useState<Dialog>(null);
  const hasButtons =
    ticket.allowedActions.length > 0 ||
    ticket.permissions.canEdit ||
    ticket.permissions.canChangePriority;
  if (!hasButtons) return null;

  return (
    <>
      <div className="flex flex-wrap gap-2">
        {ticket.allowedActions.map((a) => (
          <button
            key={a}
            className={`btn ${PRIMARY.includes(a) ? 'btn-primary' : DANGER.includes(a) ? 'btn-outline btn-error' : 'btn-outline'}`}
            onClick={() => setDialog(a)}
          >
            {ACTION_LABEL[a]}
          </button>
        ))}
        {ticket.permissions.canEdit && (
          <button className="btn btn-outline" onClick={() => setDialog('edit')}>
            <Pencil className="size-4" />
            แก้ไข
          </button>
        )}
        {ticket.permissions.canChangePriority && (
          <button className="btn btn-outline" onClick={() => setDialog('priority')}>
            <SlidersHorizontal className="size-4" />
            เปลี่ยนความสำคัญ
          </button>
        )}
      </div>
      {dialog && dialog !== 'priority' && dialog !== 'edit' && (
        <ActionDialog ticket={ticket} action={dialog} onClose={() => setDialog(null)} />
      )}
      {dialog === 'priority' && <PriorityDialog ticket={ticket} onClose={() => setDialog(null)} />}
      {dialog === 'edit' && <EditDialog ticket={ticket} onClose={() => setDialog(null)} />}
    </>
  );
}

/** หลังทำรายการสำเร็จ: อัปเดต cache ของ ticket และรีเฟรชประวัติ/รายการ */
function useRefreshAfter(ticketId: string) {
  const qc = useQueryClient();
  return (updated: TicketDetail) => {
    qc.setQueryData(['ticket', ticketId], updated);
    void qc.invalidateQueries({ queryKey: ['ticket-events', ticketId] });
    void qc.invalidateQueries({ queryKey: ['tickets'] });
    void qc.invalidateQueries({ queryKey: ['technicians'] });
  };
}

function ActionDialog({
  ticket,
  action,
  onClose,
}: {
  ticket: TicketDetail;
  action: TicketAction;
  onClose: () => void;
}) {
  const { user } = useAuth();
  const toast = useToast();
  const refresh = useRefreshAfter(ticket.id);
  const [text, setText] = useState('');
  const [note, setNote] = useState('');
  const [holdReason, setHoldReason] = useState<HoldReason>('waiting_parts');
  const [assigneeId, setAssigneeId] = useState('');
  const [score, setScore] = useState(0);
  const [error, setError] = useState<string | null>(null);

  const technicians = useQuery({
    queryKey: ['technicians'],
    queryFn: usersApi.technicians,
    enabled: action === 'assign',
  });
  const isRequester = user?.id === ticket.requesterId;

  const textRequired = ['resolve', 'reopen', 'cancel'].includes(action);
  const textLabel = {
    resolve: 'แก้ไขอย่างไร? (บันทึกวิธีแก้ไข)',
    reopen: 'เหตุผลที่เปิดงานใหม่',
    cancel: 'เหตุผลที่ยกเลิก',
    release: 'เหตุผล (ไม่บังคับ)',
  }[action as string];

  const mutation = useMutation({
    mutationFn: () => {
      const body: Record<string, unknown> = {};
      if (action === 'resolve') body.resolutionNote = text.trim();
      if (action === 'reopen' || action === 'cancel') body.reason = text.trim();
      if (action === 'release' && text.trim()) body.reason = text.trim();
      if (action === 'hold')
        Object.assign(body, { reason: holdReason, ...(note.trim() && { note: note.trim() }) });
      if (action === 'assign')
        Object.assign(body, { assigneeId, ...(note.trim() && { note: note.trim() }) });
      if (action === 'close' && isRequester && score > 0)
        Object.assign(body, { csatScore: score, ...(text.trim() && { csatComment: text.trim() }) });
      return ticketsApi.act(ticket.id, action, body);
    },
    onSuccess: (updated) => {
      refresh(updated);
      toast.success(`${ACTION_LABEL[action]}: เรียบร้อย`);
      onClose();
    },
    onError: (err) => setError(errorMessage(err)),
  });

  const invalid = (textRequired && text.trim().length < 3) || (action === 'assign' && !assigneeId);
  const confirmText = {
    claim: 'รับงานนี้ใช่ไหม?',
    start: 'เริ่มทำงานนี้เลยใช่ไหม?',
    resume: 'ทำงานต่อ? นาฬิกา SLA จะเริ่มนับต่อ',
    close: isRequester ? 'ปิดงานนี้ คุณให้คะแนนความพึงพอใจได้ด้านล่าง' : 'ปิดงานนี้แทนผู้แจ้งใช่ไหม?',
  }[action as string];

  return (
    <Modal
      open
      title={ACTION_LABEL[action]}
      onClose={onClose}
      actions={
        <button
          className={`btn ${DANGER.includes(action) ? 'btn-error' : 'btn-primary'}`}
          disabled={invalid || mutation.isPending}
          onClick={() => {
            setError(null);
            mutation.mutate();
          }}
        >
          {mutation.isPending && <span className="loading loading-spinner loading-xs" />}
          {ACTION_LABEL[action]}
        </button>
      }
    >
      <div className="space-y-3">
        {confirmText && <p>{confirmText}</p>}
        {action === 'hold' && (
          <>
            <p className="text-sm text-base-content/70">ระหว่างพักงาน นาฬิกา SLA จะหยุดนับ</p>
            <select
              className="select w-full"
              value={holdReason}
              onChange={(e) => setHoldReason(e.target.value as HoldReason)}
            >
              {(Object.keys(HOLD_REASON_LABEL) as HoldReason[]).map((r) => (
                <option key={r} value={r}>
                  {HOLD_REASON_LABEL[r]}
                </option>
              ))}
            </select>
            <textarea
              className="textarea w-full"
              placeholder="หมายเหตุ (ไม่บังคับ)"
              value={note}
              onChange={(e) => setNote(e.target.value)}
            />
          </>
        )}
        {action === 'assign' && (
          <>
            <select
              className="select w-full"
              value={assigneeId}
              onChange={(e) => setAssigneeId(e.target.value)}
            >
              <option value="">— เลือกช่าง —</option>
              {technicians.data
                ?.filter((t) => t.id !== ticket.assigneeId)
                .map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.fullName} ({t.activeTickets} active)
                  </option>
                ))}
            </select>
            <textarea
              className="textarea w-full"
              placeholder="หมายเหตุ (ไม่บังคับ)"
              value={note}
              onChange={(e) => setNote(e.target.value)}
            />
          </>
        )}
        {action === 'close' && isRequester && (
          <div>
            <p className="mb-1 text-sm font-medium">พึงพอใจแค่ไหน? (ไม่บังคับ)</p>
            <div className="rating rating-lg">
              {[1, 2, 3, 4, 5].map((n) => (
                <input
                  key={n}
                  type="radio"
                  name="csat"
                  className="mask mask-star-2 bg-warning"
                  aria-label={`${n} ดาว`}
                  checked={score === n}
                  onChange={() => setScore(n)}
                />
              ))}
            </div>
            <textarea
              className="textarea mt-2 w-full"
              placeholder="ความเห็น (ไม่บังคับ)"
              value={text}
              onChange={(e) => setText(e.target.value)}
            />
          </div>
        )}
        {textLabel && (
          <label className="block">
            <span className="mb-1 block text-sm font-medium">{textLabel}</span>
            <textarea
              className="textarea h-28 w-full"
              value={text}
              onChange={(e) => setText(e.target.value)}
            />
          </label>
        )}
        {error && (
          <div role="alert" className="alert alert-error alert-soft">
            <span>{error}</span>
          </div>
        )}
      </div>
    </Modal>
  );
}

function PriorityDialog({ ticket, onClose }: { ticket: TicketDetail; onClose: () => void }) {
  const toast = useToast();
  const refresh = useRefreshAfter(ticket.id);
  const [priority, setPriority] = useState<Priority>(ticket.priority);
  const [reason, setReason] = useState('');
  const [error, setError] = useState<string | null>(null);

  const mutation = useMutation({
    mutationFn: () => ticketsApi.changePriority(ticket.id, priority, reason.trim()),
    onSuccess: (updated) => {
      refresh(updated);
      toast.success('เปลี่ยนความสำคัญแล้ว');
      onClose();
    },
    onError: (err) => setError(errorMessage(err)),
  });

  return (
    <Modal
      open
      title="เปลี่ยนความสำคัญ"
      onClose={onClose}
      actions={
        <button
          className="btn btn-primary"
          disabled={priority === ticket.priority || reason.trim().length < 3 || mutation.isPending}
          onClick={() => mutation.mutate()}
        >
          บันทึก
        </button>
      }
    >
      <div className="space-y-3">
        <p className="text-sm text-base-content/70">
          ระบบจะคำนวณกำหนด SLA ใหม่ และบันทึกการเปลี่ยนแปลงในประวัติ
        </p>
        <select
          className="select w-full"
          value={priority}
          onChange={(e) => setPriority(e.target.value as Priority)}
        >
          {(Object.keys(PRIORITY_LABEL) as Priority[]).map((p) => (
            <option key={p} value={p}>
              {PRIORITY_LABEL[p]}
            </option>
          ))}
        </select>
        <textarea
          className="textarea h-24 w-full"
          placeholder="เหตุผล (จำเป็น)"
          value={reason}
          onChange={(e) => setReason(e.target.value)}
        />
        {error && (
          <div role="alert" className="alert alert-error alert-soft">
            <span>{error}</span>
          </div>
        )}
      </div>
    </Modal>
  );
}

function EditDialog({ ticket, onClose }: { ticket: TicketDetail; onClose: () => void }) {
  const toast = useToast();
  const refresh = useRefreshAfter(ticket.id);
  const categories = useQuery({ queryKey: ['categories'], queryFn: () => masterApi.categories() });
  const locations = useQuery({ queryKey: ['locations'], queryFn: () => masterApi.locations() });
  const [form, setForm] = useState({
    title: ticket.title,
    description: ticket.description,
    categoryId: String(ticket.categoryId),
    locationId: String(ticket.locationId),
    impact: ticket.impact,
    urgency: ticket.urgency,
  });
  const [error, setError] = useState<string | null>(null);
  const set = <K extends keyof typeof form>(k: K, v: (typeof form)[K]) =>
    setForm((f) => ({ ...f, [k]: v }));

  const mutation = useMutation({
    mutationFn: () =>
      ticketsApi.update(ticket.id, {
        title: form.title.trim(),
        description: form.description.trim(),
        categoryId: Number(form.categoryId),
        locationId: Number(form.locationId),
        impact: form.impact,
        urgency: form.urgency,
      }),
    onSuccess: (updated) => {
      refresh(updated);
      toast.success('แก้ไขงานแล้ว');
      onClose();
    },
    onError: (err) => setError(errorMessage(err)),
  });

  const levels: Level[] = ['low', 'medium', 'high'];
  return (
    <Modal
      open
      wide
      title="แก้ไขงานแจ้งซ่อม"
      onClose={onClose}
      actions={
        <button
          className="btn btn-primary"
          disabled={mutation.isPending}
          onClick={() => mutation.mutate()}
        >
          บันทึกการแก้ไข
        </button>
      }
    >
      <div className="space-y-3">
        <input
          className="input w-full"
          value={form.title}
          onChange={(e) => set('title', e.target.value)}
          aria-label="หัวข้อ"
        />
        <textarea
          className="textarea h-28 w-full"
          value={form.description}
          onChange={(e) => set('description', e.target.value)}
          aria-label="รายละเอียด"
        />
        <div className="grid gap-3 sm:grid-cols-2">
          <select
            className="select w-full"
            value={form.categoryId}
            onChange={(e) => set('categoryId', e.target.value)}
            aria-label="หมวดหมู่"
          >
            {categories.data?.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
          <select
            className="select w-full"
            value={form.locationId}
            onChange={(e) => set('locationId', e.target.value)}
            aria-label="สถานที่"
          >
            {locations.data?.map((l) => (
              <option key={l.id} value={l.id}>
                {l.building} · {l.room}
              </option>
            ))}
          </select>
          <select
            className="select w-full"
            value={form.impact}
            onChange={(e) => set('impact', e.target.value as Level)}
            aria-label="ผลกระทบ"
          >
            {levels.map((l) => (
              <option key={l} value={l}>
                Impact: {LEVEL_LABEL[l]}
              </option>
            ))}
          </select>
          <select
            className="select w-full"
            value={form.urgency}
            onChange={(e) => set('urgency', e.target.value as Level)}
            aria-label="ความเร่งด่วน"
          >
            {levels.map((l) => (
              <option key={l} value={l}>
                Urgency: {LEVEL_LABEL[l]}
              </option>
            ))}
          </select>
        </div>
        {error && (
          <div role="alert" className="alert alert-error alert-soft">
            <span>{error}</span>
          </div>
        )}
      </div>
    </Modal>
  );
}
