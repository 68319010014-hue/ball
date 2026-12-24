import { useQuery } from '@tanstack/react-query';
import { ArrowLeft, Star } from 'lucide-react';
import type { ReactNode } from 'react';
import { Link, useParams } from 'react-router';
import { ticketsApi } from '@/api/services';
import { ApiError } from '@/api/client';
import { AttachmentsPanel } from '@/components/tickets/AttachmentsPanel';
import { TicketActions } from '@/components/tickets/TicketActions';
import { TicketProgress } from '@/components/tickets/TicketProgress';
import { Timeline } from '@/components/tickets/Timeline';
import { PriorityBadge, SlaBadge, StatusBadge } from '@/components/ui/Badges';
import { ErrorAlert } from '@/components/ui/Misc';
import { Spinner } from '@/components/ui/Spinner';
import { errorMessage } from '@/lib/forms';
import { formatDateTime, HOLD_REASON_LABEL, LEVEL_LABEL } from '@/lib/format';

const Row = ({ label, children }: { label: string; children: ReactNode }) => (
  <div className="flex justify-between gap-4 py-1.5 text-sm">
    <dt className="text-base-content/60">{label}</dt>
    <dd className="text-right font-medium">{children}</dd>
  </div>
);

export default function TicketDetailPage() {
  const { id = '' } = useParams();
  const query = useQuery({
    queryKey: ['ticket', id],
    queryFn: () => ticketsApi.get(id),
    retry: false,
  });

  if (query.isPending) return <Spinner />;
  if (query.isError) {
    const notFound = query.error instanceof ApiError && query.error.status === 404;
    return (
      <div className="space-y-4">
        <ErrorAlert message={notFound ? 'ไม่พบงานนี้ หรือคุณไม่มีสิทธิ์เข้าถึง' : errorMessage(query.error)} />
        <Link to="/tickets" className="btn btn-sm">
          <ArrowLeft className="size-4" />
          กลับไปรายการงาน
        </Link>
      </div>
    );
  }

  const t = query.data;
  return (
    <>
      <Link to="/tickets" className="btn btn-ghost btn-sm mb-3">
        <ArrowLeft className="size-4" />
        งานทั้งหมด
      </Link>

      <div className="mb-5 flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="font-mono text-sm text-base-content/60">{t.ticketNo}</p>
          <h1 className="text-2xl font-bold leading-snug sm:text-3xl">{t.title}</h1>
          <div className="mt-2 flex flex-wrap gap-2">
            <StatusBadge status={t.status} />
            <PriorityBadge priority={t.priority} />
            {t.holdReason && (
              <span className="badge badge-accent badge-outline">
                {HOLD_REASON_LABEL[t.holdReason]}
              </span>
            )}
            {t.reopenCount > 0 && (
              <span className="badge badge-outline">เปิดงานใหม่ {t.reopenCount} ครั้ง</span>
            )}
          </div>
        </div>
      </div>

      <section className="mb-5 space-y-4 rounded-box bg-base-100 p-5 shadow">
        <TicketProgress ticket={t} />
        <TicketActions ticket={t} />
      </section>

      <div className="grid gap-5 lg:grid-cols-3">
        <div className="space-y-5 lg:col-span-2">
          <section className="rounded-box bg-base-100 p-5 shadow">
            <h2 className="mb-2 text-lg font-semibold">รายละเอียด</h2>
            <p className="whitespace-pre-wrap">{t.description}</p>
            {t.resolutionNote && (
              <div className="mt-4 rounded-box bg-success/10 p-3">
                <p className="text-sm font-semibold text-success">การแก้ไข</p>
                <p className="whitespace-pre-wrap">{t.resolutionNote}</p>
              </div>
            )}
            {t.cancelReason && (
              <div className="mt-4 rounded-box bg-error/10 p-3">
                <p className="text-sm font-semibold text-error">ยกเลิก</p>
                <p>{t.cancelReason}</p>
              </div>
            )}
            {t.csatScore !== null && (
              <div className="mt-4 rounded-box bg-base-200 p-3">
                <p className="flex items-center gap-1 text-sm font-semibold">
                  ความพึงพอใจ:
                  {Array.from({ length: 5 }, (_, i) => (
                    <Star
                      key={i}
                      className={`size-4 ${i < t.csatScore! ? 'fill-warning text-warning' : 'text-base-content/30'}`}
                    />
                  ))}
                </p>
                {t.csatComment && <p className="text-sm">“{t.csatComment}”</p>}
              </div>
            )}
          </section>
          <Timeline ticket={t} />
        </div>

        <div className="space-y-5">
          <section className="rounded-box bg-base-100 p-5 shadow">
            <h2 className="mb-2 text-lg font-semibold">SLA</h2>
            <dl className="divide-y divide-base-200">
              <Row label="กำหนดตอบรับ">
                <span className="flex items-center justify-end gap-2">
                  {formatDateTime(t.responseDueAt)}
                  <SlaBadge status={t.sla.response} />
                </span>
              </Row>
              <Row label="กำหนดแก้ไข">
                <span className="flex items-center justify-end gap-2">
                  {formatDateTime(t.resolutionDueAt)}
                  <SlaBadge status={t.sla.resolution} />
                </span>
              </Row>
              {t.slaPausedAt && <Row label="นาฬิกาหยุดนับตั้งแต่">{formatDateTime(t.slaPausedAt)}</Row>}
            </dl>
            <p className="mt-2 text-xs text-base-content/60">
              เฉพาะเวลาทำการ จ.–ศ. 08:30–16:30 (เวลาไทย) นาฬิกาจะหยุดนับระหว่างพักงาน และหลังแก้ไขแล้ว
            </p>
          </section>

          <section className="rounded-box bg-base-100 p-5 shadow">
            <h2 className="mb-2 text-lg font-semibold">ข้อมูล</h2>
            <dl className="divide-y divide-base-200">
              <Row label="ผู้แจ้ง">{t.requesterName}</Row>
              <Row label="ผู้รับผิดชอบ">
                {t.assigneeName ?? <span className="text-base-content/50">ยังไม่มีผู้รับ</span>}
              </Row>
              <Row label="หมวดหมู่">{t.categoryName}</Row>
              <Row label="สถานที่">
                {t.locationName}
                <br />
                <span className="text-xs font-normal text-base-content/60">
                  {t.building} · {t.room}
                </span>
              </Row>
              {t.assetId && (
                <Row label="ครุภัณฑ์">
                  <Link className="link" to={`/assets/${t.assetId}`}>
                    {t.assetTag}
                  </Link>{' '}
                  · {t.assetName}
                </Row>
              )}
              <Row label="ผลกระทบ / ความเร่งด่วน">
                {LEVEL_LABEL[t.impact]} / {LEVEL_LABEL[t.urgency]}
              </Row>
              <Row label="วันที่สร้าง">{formatDateTime(t.createdAt)}</Row>
              <Row label="มอบหมายครั้งแรก">{formatDateTime(t.firstAssignedAt)}</Row>
              {t.resolvedAt && <Row label="แก้ไขแล้ว">{formatDateTime(t.resolvedAt)}</Row>}
              {t.closedAt && <Row label="ปิดงานแล้ว">{formatDateTime(t.closedAt)}</Row>}
            </dl>
          </section>

          <AttachmentsPanel ticket={t} />
        </div>
      </div>
    </>
  );
}
