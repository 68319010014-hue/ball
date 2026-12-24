import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { ArrowLeft } from 'lucide-react';
import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import { ApiError } from '@/api/client';
import { masterApi } from '@/api/services';
import { PriorityBadge, StatusBadge } from '@/components/ui/Badges';
import { EmptyState, ErrorAlert, PageHeader } from '@/components/ui/Misc';
import { Pagination } from '@/components/ui/Pagination';
import { Spinner } from '@/components/ui/Spinner';
import { errorMessage } from '@/lib/forms';
import { formatDate } from '@/lib/format';
import type { Asset } from '@/types/api';

export function AssetsPage() {
  const navigate = useNavigate();
  const [q, setQ] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [page, setPage] = useState(1);
  const categories = useQuery({ queryKey: ['categories'], queryFn: () => masterApi.categories() });
  const list = useQuery({
    queryKey: ['assets', { q, categoryId, page }],
    queryFn: () => masterApi.assets({ q, categoryId, page, pageSize: 20 }),
    placeholderData: keepPreviousData,
  });

  return (
    <>
      <PageHeader title="ทะเบียนครุภัณฑ์" subtitle="ครุภัณฑ์ทั้งหมดและประวัติการซ่อม" />
      <div className="mb-4 grid gap-3 rounded-box bg-base-100 p-4 shadow sm:grid-cols-3">
        <input
          type="search"
          className="input w-full sm:col-span-2"
          placeholder="ค้นหารหัส ชื่อ หรือ serial…"
          value={q}
          onChange={(e) => {
            setQ(e.target.value);
            setPage(1);
          }}
        />
        <select
          className="select w-full"
          value={categoryId}
          onChange={(e) => {
            setCategoryId(e.target.value);
            setPage(1);
          }}
        >
          <option value="">ทุกหมวดหมู่</option>
          {categories.data?.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </select>
      </div>
      {list.isError && <ErrorAlert message={errorMessage(list.error)} />}
      {list.isPending ? (
        <Spinner />
      ) : (
        list.data &&
        (list.data.data.length === 0 ? (
          <div className="rounded-box bg-base-100 shadow">
            <EmptyState title="ไม่พบครุภัณฑ์" />
          </div>
        ) : (
          <div className="rounded-box bg-base-100 p-2 shadow">
            <div className="overflow-x-auto">
              <table className="table table-zebra">
                <thead>
                  <tr>
                    <th>รหัส</th>
                    <th>ชื่อ</th>
                    <th>หมวดหมู่</th>
                    <th>สถานที่</th>
                    <th>สถานะ</th>
                  </tr>
                </thead>
                <tbody>
                  {(list.data.data as Asset[]).map((a) => (
                    <tr
                      key={a.id}
                      className="hover cursor-pointer"
                      onClick={() => void navigate(`/assets/${a.id}`)}
                    >
                      <td className="font-mono text-xs">{a.assetTag}</td>
                      <td>{a.name}</td>
                      <td>{a.categoryName}</td>
                      <td className="text-sm">{a.locationName ?? '—'}</td>
                      <td>
                        <span
                          className={`badge badge-sm ${a.status === 'active' ? 'badge-success' : 'badge-ghost'}`}
                        >
                          {a.status}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <Pagination
              page={list.data.meta.page}
              totalPages={list.data.meta.totalPages}
              total={list.data.meta.total}
              onChange={setPage}
            />
          </div>
        ))
      )}
    </>
  );
}

export function AssetDetailPage() {
  const { id = '' } = useParams();
  const query = useQuery({
    queryKey: ['asset', id],
    queryFn: () => masterApi.asset(Number(id)),
    retry: false,
  });
  if (query.isPending) return <Spinner />;
  if (query.isError) {
    return (
      <div className="space-y-4">
        <ErrorAlert
          message={
            query.error instanceof ApiError && query.error.status === 404
              ? 'ไม่พบครุภัณฑ์นี้'
              : errorMessage(query.error)
          }
        />
        <Link to="/assets" className="btn btn-sm">
          <ArrowLeft className="size-4" />
          ย้อนกลับ
        </Link>
      </div>
    );
  }
  const a = query.data;
  const fields: Array<[string, string]> = [
    ['หมวดหมู่', a.categoryName],
    ['สถานที่', a.locationName ?? '—'],
    ['ยี่ห้อ / รุ่น', [a.brand, a.model].filter(Boolean).join(' ') || '—'],
    ['หมายเลขเครื่อง (serial)', a.serialNumber ?? '—'],
    ['วันที่ซื้อ', formatDate(a.purchasedAt)],
    ['สถานะ', a.status],
    ['ซ่อมทั้งหมด (ครั้ง)', String(a.repairCount)],
  ];
  return (
    <>
      <Link to="/assets" className="btn btn-ghost btn-sm mb-3">
        <ArrowLeft className="size-4" />
        ครุภัณฑ์ทั้งหมด
      </Link>
      <PageHeader title={a.name} subtitle={a.assetTag} />
      <div className="grid gap-5 lg:grid-cols-3">
        <section className="rounded-box bg-base-100 p-5 shadow">
          <dl className="divide-y divide-base-200">
            {fields.map(([k, v]) => (
              <div key={k} className="flex justify-between gap-4 py-1.5 text-sm">
                <dt className="text-base-content/60">{k}</dt>
                <dd className="text-right font-medium">{v}</dd>
              </div>
            ))}
          </dl>
          {a.notes && <p className="mt-3 text-sm text-base-content/70">{a.notes}</p>}
        </section>
        <section className="rounded-box bg-base-100 p-5 shadow lg:col-span-2">
          <h2 className="mb-3 text-lg font-semibold">ประวัติการซ่อม</h2>
          {a.history.length === 0 ? (
            <EmptyState title="ยังไม่เคยซ่อม" />
          ) : (
            <div className="overflow-x-auto">
              <table className="table table-sm">
                <thead>
                  <tr>
                    <th>งาน</th>
                    <th>ปัญหา</th>
                    <th>ความสำคัญ</th>
                    <th>สถานะ</th>
                    <th>วันที่แจ้ง</th>
                  </tr>
                </thead>
                <tbody>
                  {a.history.map((h) => (
                    <tr key={h.id}>
                      <td>
                        <Link className="link font-mono text-xs" to={`/tickets/${h.id}`}>
                          {h.ticketNo}
                        </Link>
                      </td>
                      <td className="max-w-72">
                        <div className="truncate">{h.title}</div>
                        {h.resolutionNote && (
                          <div className="truncate text-xs text-base-content/60">
                            วิธีแก้: {h.resolutionNote}
                          </div>
                        )}
                      </td>
                      <td>
                        <PriorityBadge priority={h.priority} />
                      </td>
                      <td>
                        <StatusBadge status={h.status} />
                      </td>
                      <td className="text-sm">{formatDate(h.createdAt)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </div>
    </>
  );
}
