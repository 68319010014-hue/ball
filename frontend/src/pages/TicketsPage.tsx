import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { Plus, Search, SlidersHorizontal } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router';
import { masterApi, ticketsApi, usersApi } from '@/api/services';
import { useAuth } from '@/auth/AuthProvider';
import { PriorityBadge, SlaBadge, StatusBadge } from '@/components/ui/Badges';
import { EmptyState, ErrorAlert, PageHeader } from '@/components/ui/Misc';
import { Pagination } from '@/components/ui/Pagination';
import { Spinner } from '@/components/ui/Spinner';
import { errorMessage } from '@/lib/forms';
import { formatDateTime, PRIORITY_LABEL, STATUS_LABEL } from '@/lib/format';
import type { Priority, Status } from '@/types/api';

const PAGE_SIZE = 15;

// ปุ่มกรองสถานะ (ไม่ใส่ยกเลิก/ปิดแล้วเป็นปุ่มแยก เพื่อให้แถวไม่ยาวเกินไป)
const STATUS_CHIPS: Array<{ value: Status; label: string }> = (
  ['open', 'assigned', 'in_progress', 'on_hold', 'resolved', 'closed', 'cancelled'] as Status[]
).map((value) => ({ value, label: STATUS_LABEL[value] }));

// แถบสีซ้ายของการ์ด บอกความสำคัญให้เห็นทันที
const PRIORITY_BAR: Record<Priority, string> = {
  p1: 'border-error',
  p2: 'border-warning',
  p3: 'border-info',
  p4: 'border-base-300',
};

export default function TicketsPage() {
  const { user } = useAuth();
  const [params, setParams] = useSearchParams();
  const role = user!.role;

  // ตัวกรองเก็บใน URL (?status=open&page=2) → แชร์ลิงก์/กด Back ได้ และรีเฟรชแล้วไม่หาย
  const get = (key: string) => params.get(key) ?? '';
  const update = (changes: Record<string, string>) => {
    const next = new URLSearchParams(params);
    for (const [k, v] of Object.entries(changes)) {
      if (v) next.set(k, v);
      else next.delete(k);
    }
    if (!('page' in changes)) next.delete('page');
    setParams(next, { replace: true });
  };

  // ช่องค้นหา: พิมพ์แล้วรอ 400ms ค่อยค้น (ไม่ยิง API ทุกตัวอักษร)
  const [search, setSearch] = useState(get('q'));
  useEffect(() => {
    const t = setTimeout(() => {
      if (search !== get('q')) update({ q: search });
    }, 400);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [search]);

  const view: 'queue' | 'mine' | undefined =
    role === 'technician' ? (get('view') === 'queue' ? 'queue' : 'mine') : undefined;
  const filters = {
    page: Number(get('page') || 1),
    pageSize: PAGE_SIZE,
    view,
    q: get('q'),
    status: get('status'),
    priority: get('priority'),
    categoryId: get('categoryId'),
    assigneeId: get('assigneeId'),
    overdue: get('overdue') === 'true' ? true : undefined,
    sort: get('sort') || 'createdAt',
    order: (get('order') || 'desc') as 'asc' | 'desc',
  };

  const tickets = useQuery({
    queryKey: ['tickets', filters],
    queryFn: () => ticketsApi.list(filters),
    placeholderData: keepPreviousData,
  });
  const categories = useQuery({ queryKey: ['categories'], queryFn: () => masterApi.categories() });
  const technicians = useQuery({
    queryKey: ['technicians'],
    queryFn: usersApi.technicians,
    enabled: role === 'admin',
  });

  const showAssignee = role !== 'technician' || view === 'queue';

  return (
    <>
      <PageHeader
        title={
          role === 'user'
            ? 'งานของฉัน'
            : role === 'technician'
              ? view === 'queue'
                ? 'คิวงานที่ยังไม่มีผู้รับ'
                : 'งานของฉัน'
              : 'งานทั้งหมด'
        }
        actions={
          role === 'user' && (
            <Link to="/tickets/new" className="btn btn-primary">
              <Plus className="size-4" />
              แจ้งซ่อมใหม่
            </Link>
          )
        }
      />

      {role === 'technician' && (
        <div role="tablist" className="tabs tabs-box mb-4 w-fit">
          <button
            role="tab"
            className={`tab ${view === 'mine' ? 'tab-active' : ''}`}
            onClick={() => update({ view: '' })}
          >
            งานของฉัน
          </button>
          <button
            role="tab"
            className={`tab ${view === 'queue' ? 'tab-active' : ''}`}
            onClick={() => update({ view: 'queue' })}
          >
            คิวงานว่าง (ยังไม่มีผู้รับ)
          </button>
        </div>
      )}

      <div className="mb-4 space-y-3 rounded-box bg-base-100 p-4 shadow">
        <label className="input w-full text-base">
          <Search className="size-5 opacity-60" />
          <input
            type="search"
            placeholder="ค้นหาหัวข้อ หรือเลขที่งาน…"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </label>

        {/* ปุ่มกรองสถานะแบบกดทีเดียว: เห็นภาพรวมและสลับได้เร็วกว่า dropdown */}
        <div className="flex flex-wrap gap-2" role="group" aria-label="กรองตามสถานะ">
          {[{ value: '', label: 'ทั้งหมด' }, ...STATUS_CHIPS].map((c) => (
            <button
              key={c.value}
              className={`btn btn-sm rounded-full ${get('status') === c.value ? 'btn-primary' : 'btn-ghost border-base-300'}`}
              onClick={() => update({ status: c.value })}
            >
              {c.label}
            </button>
          ))}
        </div>

        <details className="group">
          <summary className="link link-hover inline-flex cursor-pointer items-center gap-1 text-sm">
            <SlidersHorizontal className="size-4" />
            ตัวกรองเพิ่มเติมและการเรียงลำดับ
          </summary>
          <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <select
              className="select w-full"
              value={get('priority')}
              onChange={(e) => update({ priority: e.target.value })}
              aria-label="ความสำคัญ"
            >
              <option value="">ทุกระดับความสำคัญ</option>
              {(Object.keys(PRIORITY_LABEL) as Priority[]).map((p) => (
                <option key={p} value={p}>
                  {PRIORITY_LABEL[p]}
                </option>
              ))}
            </select>
            <select
              className="select w-full"
              value={get('categoryId')}
              onChange={(e) => update({ categoryId: e.target.value })}
              aria-label="หมวดหมู่"
            >
              <option value="">ทุกหมวดหมู่</option>
              {categories.data?.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
            {role === 'admin' && (
              <select
                className="select w-full"
                value={get('assigneeId')}
                onChange={(e) => update({ assigneeId: e.target.value })}
                aria-label="ช่าง"
              >
                <option value="">ช่างทุกคน</option>
                {technicians.data?.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.fullName}
                  </option>
                ))}
              </select>
            )}
            <select
              className="select w-full"
              value={`${filters.sort}:${filters.order}`}
              onChange={(e) => {
                const [sort, order] = e.target.value.split(':');
                update({ sort: sort ?? '', order: order ?? '' });
              }}
              aria-label="เรียงตาม"
            >
              <option value="createdAt:desc">ใหม่สุดก่อน</option>
              <option value="createdAt:asc">เก่าสุดก่อน</option>
              <option value="priority:asc">ความสำคัญสูงสุดก่อน</option>
              <option value="resolutionDueAt:asc">ใกล้ครบกำหนดก่อน</option>
              <option value="updatedAt:desc">อัปเดตล่าสุด</option>
            </select>
            <label className="label cursor-pointer justify-start gap-2 sm:col-span-2">
              <input
                type="checkbox"
                className="checkbox checkbox-error"
                checked={get('overdue') === 'true'}
                onChange={(e) => update({ overdue: e.target.checked ? 'true' : '' })}
              />
              <span>เฉพาะงานที่เกิน SLA</span>
            </label>
          </div>
        </details>
      </div>

      {tickets.isError && <ErrorAlert message={errorMessage(tickets.error)} />}
      {tickets.isPending ? (
        <Spinner />
      ) : tickets.data && tickets.data.data.length === 0 ? (
        <div className="rounded-box bg-base-100 shadow">
          <EmptyState title="ไม่พบงานแจ้งซ่อม" hint="ลองเปลี่ยนตัวกรอง" />
        </div>
      ) : (
        tickets.data && (
          <>
            <ul className="space-y-3">
              {tickets.data.data.map((t) => {
                const late = t.sla.resolution === 'breached' || t.sla.response === 'breached';
                return (
                  <li key={t.id}>
                    <Link
                      to={`/tickets/${t.id}`}
                      className={`block rounded-box border-l-8 bg-base-100 p-4 shadow transition hover:shadow-md ${PRIORITY_BAR[t.priority]}`}
                    >
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div className="min-w-0 flex-1">
                          <p className="font-mono text-xs text-base-content/60">{t.ticketNo}</p>
                          <h2 className="text-lg font-semibold leading-snug">{t.title}</h2>
                        </div>
                        <div className="flex flex-wrap items-center gap-2">
                          <PriorityBadge priority={t.priority} />
                          <StatusBadge status={t.status} />
                          {late && <SlaBadge status="breached" />}
                        </div>
                      </div>
                      <p className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-sm text-base-content/70">
                        <span>📍 {t.locationName}</span>
                        <span>
                          🏷️ {t.categoryName}
                          {t.assetTag ? ` · ${t.assetTag}` : ''}
                        </span>
                        {role !== 'user' && <span>🙋 {t.requesterName}</span>}
                        {showAssignee && <span>🔧 {t.assigneeName ?? 'ยังไม่มีผู้รับ'}</span>}
                        <span>🕒 {formatDateTime(t.createdAt)}</span>
                      </p>
                    </Link>
                  </li>
                );
              })}
            </ul>
            <div className="mt-2 rounded-box bg-base-100 px-3 shadow">
              <Pagination
                page={tickets.data.meta.page}
                totalPages={tickets.data.meta.totalPages}
                total={tickets.data.meta.total}
                onChange={(p) => update({ page: String(p) })}
              />
            </div>
          </>
        )
      )}
    </>
  );
}
