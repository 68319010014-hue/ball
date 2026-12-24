import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Lock } from 'lucide-react';
import { useState } from 'react';
import { ticketsApi } from '@/api/services';
import { useToast } from '@/components/ui/Toast';
import { errorMessage } from '@/lib/forms';
import { formatDateTime, HOLD_REASON_LABEL, PRIORITY_LABEL, STATUS_LABEL } from '@/lib/format';
import type {
  HoldReason,
  Priority,
  Status,
  TicketComment,
  TicketDetail,
  TicketEvent,
} from '@/types/api';

function describeEvent(e: TicketEvent): string {
  switch (e.eventType) {
    case 'created':
      return 'สร้างงานแจ้งซ่อม';
    case 'updated':
      return e.note ?? 'แก้ไขงานแล้ว';
    case 'status_changed':
      return `สถานะ: ${STATUS_LABEL[e.fromValue as Status] ?? e.fromValue} → ${STATUS_LABEL[e.toValue as Status] ?? e.toValue}`;
    case 'assigned':
      return e.fromValue
        ? `เปลี่ยนผู้รับผิดชอบ: ${e.fromValue} → ${e.toValue}`
        : `มอบหมายให้ ${e.toValue}`;
    case 'unassigned':
      return `คืนงานเข้าคิว (เดิมคือ ${e.fromValue})`;
    case 'priority_changed':
      return `ความสำคัญ: ${PRIORITY_LABEL[e.fromValue as Priority] ?? e.fromValue} → ${PRIORITY_LABEL[e.toValue as Priority] ?? e.toValue}`;
    case 'attachment_added':
      return `เพิ่มรูปแนบ: ${e.toValue}`;
  }
}

/** เนื้อหา note อาจเป็นรหัสเหตุผลพักงาน → แปลงเป็นข้อความอ่านง่าย */
function describeNote(e: TicketEvent): string | null {
  if (!e.note || e.eventType === 'updated') return null;
  const [code, ...rest] = e.note.split(': ');
  if (code && code in HOLD_REASON_LABEL)
    return [HOLD_REASON_LABEL[code as HoldReason], ...rest].join(': ');
  return e.note;
}

type Entry =
  | { at: string; kind: 'event'; event: TicketEvent }
  | { at: string; kind: 'comment'; comment: TicketComment };

export function Timeline({ ticket }: { ticket: TicketDetail }) {
  const qc = useQueryClient();
  const toast = useToast();
  const events = useQuery({
    queryKey: ['ticket-events', ticket.id],
    queryFn: () => ticketsApi.events(ticket.id),
  });
  const comments = useQuery({
    queryKey: ['ticket-comments', ticket.id],
    queryFn: () => ticketsApi.comments(ticket.id),
  });
  const [body, setBody] = useState('');
  const [internal, setInternal] = useState(false);

  const add = useMutation({
    mutationFn: () =>
      ticketsApi.addComment(ticket.id, body.trim(), internal ? 'internal' : 'public'),
    onSuccess: () => {
      setBody('');
      void qc.invalidateQueries({ queryKey: ['ticket-comments', ticket.id] });
    },
    onError: (err) => toast.error(errorMessage(err)),
  });

  const entries: Entry[] = [
    ...(events.data ?? []).map((event): Entry => ({ at: event.createdAt, kind: 'event', event })),
    ...(comments.data ?? []).map((comment): Entry => ({
      at: comment.createdAt,
      kind: 'comment',
      comment,
    })),
  ].sort((a, b) => a.at.localeCompare(b.at));

  return (
    <section className="rounded-box bg-base-100 p-5 shadow">
      <h2 className="mb-4 text-lg font-semibold">ความเคลื่อนไหว</h2>
      <ol className="space-y-3">
        {entries.map((entry) =>
          entry.kind === 'event' ? (
            <li key={`e${entry.event.id}`} className="flex gap-3 text-sm">
              <span className="mt-1.5 size-2 shrink-0 rounded-full bg-base-content/30" />
              <div>
                <p>
                  <span className="font-medium">{describeEvent(entry.event)}</span>
                  <span className="text-base-content/60">
                    {' '}
                    · {entry.event.actor?.fullName ?? 'ระบบ'} ·{' '}
                    {formatDateTime(entry.event.createdAt)}
                  </span>
                </p>
                {describeNote(entry.event) && (
                  <p className="text-base-content/70">“{describeNote(entry.event)}”</p>
                )}
              </div>
            </li>
          ) : (
            <li
              key={`c${entry.comment.id}`}
              className={`rounded-box border p-3 ${entry.comment.visibility === 'internal' ? 'border-warning bg-warning/10' : 'border-base-300'}`}
            >
              <p className="mb-1 flex flex-wrap items-center gap-2 text-sm">
                <span className="font-semibold">{entry.comment.author.fullName}</span>
                {entry.comment.visibility === 'internal' && (
                  <span className="badge badge-warning badge-sm gap-1">
                    <Lock className="size-3" />
                    หมายเหตุภายใน
                  </span>
                )}
                <span className="text-base-content/60">
                  {formatDateTime(entry.comment.createdAt)}
                </span>
              </p>
              <p className="whitespace-pre-wrap">{entry.comment.body}</p>
            </li>
          ),
        )}
      </ol>

      {ticket.permissions.canComment ? (
        <form
          className="mt-5 space-y-2"
          onSubmit={(e) => {
            e.preventDefault();
            if (body.trim()) add.mutate();
          }}
        >
          <textarea
            className="textarea w-full"
            placeholder={internal ? 'เขียนหมายเหตุภายใน (เห็นเฉพาะเจ้าหน้าที่)…' : 'เขียนความเห็น…'}
            value={body}
            onChange={(e) => setBody(e.target.value)}
          />
          <div className="flex flex-wrap items-center justify-between gap-2">
            {ticket.permissions.canWriteInternalNote ? (
              <label className="label cursor-pointer gap-2">
                <input
                  type="checkbox"
                  className="checkbox checkbox-sm checkbox-warning"
                  checked={internal}
                  onChange={(e) => setInternal(e.target.checked)}
                />
                หมายเหตุภายใน (ผู้แจ้งไม่เห็น)
              </label>
            ) : (
              <span />
            )}
            <button className="btn btn-primary btn-sm" disabled={!body.trim() || add.isPending}>
              ส่ง
            </button>
          </div>
        </form>
      ) : (
        <p className="mt-4 text-sm text-base-content/60">งานนี้ปิดรับความเห็นแล้ว</p>
      )}
    </section>
  );
}
