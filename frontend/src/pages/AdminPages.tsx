import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState, type ReactNode } from 'react';
import { masterApi, usersApi } from '@/api/services';
import { useAuth } from '@/auth/AuthProvider';
import { EmptyState, ErrorAlert, PageHeader } from '@/components/ui/Misc';
import { Modal } from '@/components/ui/Modal';
import { Pagination } from '@/components/ui/Pagination';
import { Spinner } from '@/components/ui/Spinner';
import { useToast } from '@/components/ui/Toast';
import { errorMessage } from '@/lib/forms';
import { formatDateTime, formatMinutes, PRIORITY_LABEL } from '@/lib/format';
import type { AdminUser, Category, Department, Location, Role, SlaPolicy } from '@/types/api';

/* ---------- Users ---------- */
export function UsersAdminPage() {
  const { user: me } = useAuth();
  const qc = useQueryClient();
  const toast = useToast();
  const [q, setQ] = useState('');
  const [role, setRole] = useState('');
  const [page, setPage] = useState(1);
  const [tempPassword, setTempPassword] = useState<{ name: string; password: string } | null>(null);

  const list = useQuery({
    queryKey: ['users', { q, role, page }],
    queryFn: () => usersApi.list({ q, role, page, pageSize: 15 }),
    placeholderData: keepPreviousData,
  });
  const refresh = () => {
    void qc.invalidateQueries({ queryKey: ['users'] });
    void qc.invalidateQueries({ queryKey: ['technicians'] });
  };
  const onError = (err: unknown) => toast.error(errorMessage(err));

  const setRoleM = useMutation({
    mutationFn: (v: { id: string; role: Role }) => usersApi.setRole(v.id, v.role),
    onSuccess: () => {
      toast.success('เปลี่ยนบทบาทแล้ว');
      refresh();
    },
    onError,
  });
  const statusM = useMutation({
    mutationFn: (v: { id: string; active: boolean }) => usersApi.setStatus(v.id, v.active),
    onSuccess: () => {
      toast.success('เปลี่ยนสถานะแล้ว');
      refresh();
    },
    onError,
  });
  const resetM = useMutation({
    mutationFn: (u: AdminUser) =>
      usersApi
        .resetPassword(u.id)
        .then((r) => ({ name: u.fullName, password: r.temporaryPassword })),
    onSuccess: (r) => setTempPassword(r),
    onError,
  });

  return (
    <>
      <PageHeader title="ผู้ใช้" subtitle="บทบาท การเปิด/ปิดใช้งาน และรีเซ็ตรหัสผ่าน" />
      <div className="mb-4 grid gap-3 rounded-box bg-base-100 p-4 shadow sm:grid-cols-3">
        <input
          type="search"
          className="input w-full sm:col-span-2"
          placeholder="ค้นหาชื่อหรืออีเมล…"
          value={q}
          onChange={(e) => {
            setQ(e.target.value);
            setPage(1);
          }}
        />
        <select
          className="select w-full"
          value={role}
          onChange={(e) => {
            setRole(e.target.value);
            setPage(1);
          }}
        >
          <option value="">ทุกบทบาท</option>
          <option value="user">ผู้ใช้งาน</option>
          <option value="technician">ช่าง</option>
          <option value="admin">ผู้ดูแลระบบ</option>
        </select>
      </div>
      {list.isError && <ErrorAlert message={errorMessage(list.error)} />}
      {list.isPending ? (
        <Spinner />
      ) : (
        list.data && (
          <div className="rounded-box bg-base-100 p-2 shadow">
            <div className="overflow-x-auto">
              <table className="table">
                <thead>
                  <tr>
                    <th>ชื่อ</th>
                    <th>บทบาท</th>
                    <th>สถานะ</th>
                    <th>เข้าสู่ระบบล่าสุด</th>
                    <th />
                  </tr>
                </thead>
                <tbody>
                  {list.data.data.map((u) => (
                    <tr key={u.id} className={u.isActive ? '' : 'opacity-60'}>
                      <td>
                        <div className="font-medium">{u.fullName}</div>
                        <div className="text-xs text-base-content/60">{u.email}</div>
                      </td>
                      <td>
                        <select
                          className="select select-sm"
                          value={u.role}
                          disabled={u.id === me?.id}
                          onChange={(e) =>
                            setRoleM.mutate({ id: u.id, role: e.target.value as Role })
                          }
                          aria-label={`บทบาทของ ${u.fullName}`}
                        >
                          <option value="user">ผู้ใช้งาน</option>
                          <option value="technician">ช่าง</option>
                          <option value="admin">ผู้ดูแลระบบ</option>
                        </select>
                      </td>
                      <td>
                        <span
                          className={`badge badge-sm ${u.isActive ? 'badge-success' : 'badge-ghost'}`}
                        >
                          {u.isActive ? 'ใช้งานอยู่' : 'ปิดใช้งาน'}
                        </span>
                      </td>
                      <td className="text-sm">{formatDateTime(u.lastLoginAt)}</td>
                      <td className="space-x-1 text-right">
                        <button className="btn btn-xs btn-outline" onClick={() => resetM.mutate(u)}>
                          รีเซ็ตรหัสผ่าน
                        </button>
                        {u.id !== me?.id && (
                          <button
                            className={`btn btn-xs ${u.isActive ? 'btn-outline btn-error' : 'btn-outline btn-success'}`}
                            onClick={() => statusM.mutate({ id: u.id, active: !u.isActive })}
                          >
                            {u.isActive ? 'ปิดใช้งาน' : 'เปิดใช้งาน'}
                          </button>
                        )}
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
        )
      )}
      <Modal
        open={tempPassword !== null}
        title="รหัสผ่านชั่วคราว"
        onClose={() => setTempPassword(null)}
      >
        <p className="mb-2">
          ส่งรหัสผ่านนี้ให้ <b>{tempPassword?.name}</b> รหัสนี้แสดงครั้งเดียวเท่านั้น
          และเขาต้องเปลี่ยนรหัสใหม่ตอนเข้าสู่ระบบครั้งถัดไป
        </p>
        <code className="block rounded-box bg-base-200 p-3 text-center text-lg select-all">
          {tempPassword?.password}
        </code>
      </Modal>
    </>
  );
}

/* ---------- Generic master-data editor (categories / locations / departments) ---------- */
interface FieldDef {
  name: string;
  label: string;
  type?: 'text' | 'number';
  required?: boolean;
}

interface MasterPageProps<T extends { id: number; isActive: boolean }> {
  title: string;
  subtitle: string;
  queryKey: string;
  load: () => Promise<T[]>;
  columns: Array<{ header: string; cell: (row: T) => ReactNode }>;
  create: (body: Record<string, string>) => Promise<unknown>;
  update: (id: number, body: { isActive: boolean }) => Promise<unknown>;
  fields: FieldDef[];
  emptyForm: Record<string, string>;
}

function MasterPage<T extends { id: number; isActive: boolean }>({
  title,
  subtitle,
  queryKey,
  load,
  columns,
  create,
  update,
  fields,
  emptyForm,
}: MasterPageProps<T>) {
  const qc = useQueryClient();
  const toast = useToast();
  const [form, setForm] = useState<Record<string, string> | null>(null);
  const [error, setError] = useState<string | null>(null);
  const list = useQuery({ queryKey: [queryKey, 'all'], queryFn: load });

  const done = () => void qc.invalidateQueries({ queryKey: [queryKey] });
  const save = useMutation({
    mutationFn: () => create(form ?? {}),
    onSuccess: () => {
      toast.success('สร้างแล้ว');
      setForm(null);
      done();
    },
    onError: (err) => setError(errorMessage(err)),
  });
  const toggle = useMutation({
    mutationFn: (row: T) => update(row.id, { isActive: !row.isActive }),
    onSuccess: done,
    onError: (err) => toast.error(errorMessage(err)),
  });

  return (
    <>
      <PageHeader
        title={title}
        subtitle={subtitle}
        actions={
          <button
            className="btn btn-primary"
            onClick={() => {
              setError(null);
              setForm({ ...emptyForm });
            }}
          >
            เพิ่มใหม่
          </button>
        }
      />
      {list.isError && <ErrorAlert message={errorMessage(list.error)} />}
      {list.isPending ? (
        <Spinner />
      ) : list.data?.length === 0 ? (
        <div className="rounded-box bg-base-100 shadow">
          <EmptyState title="ยังไม่มีข้อมูล" />
        </div>
      ) : (
        <div className="overflow-x-auto rounded-box bg-base-100 p-2 shadow">
          <table className="table table-zebra">
            <thead>
              <tr>
                {columns.map((c) => (
                  <th key={c.header}>{c.header}</th>
                ))}
                <th>สถานะ</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {list.data?.map((row) => (
                <tr key={row.id} className={row.isActive ? '' : 'opacity-60'}>
                  {columns.map((c) => (
                    <td key={c.header}>{c.cell(row)}</td>
                  ))}
                  <td>
                    <span
                      className={`badge badge-sm ${row.isActive ? 'badge-success' : 'badge-ghost'}`}
                    >
                      {row.isActive ? 'ใช้งานอยู่' : 'ไม่ใช้งาน'}
                    </span>
                  </td>
                  <td className="text-right">
                    <button className="btn btn-xs btn-outline" onClick={() => toggle.mutate(row)}>
                      {row.isActive ? 'ปิดใช้งาน' : 'เปิดใช้งาน'}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <Modal
        open={form !== null}
        title={`เพิ่ม — ${title}`}
        onClose={() => setForm(null)}
        actions={
          <button
            className="btn btn-primary"
            disabled={save.isPending || fields.some((f) => f.required && !form?.[f.name]?.trim())}
            onClick={() => {
              setError(null);
              save.mutate();
            }}
          >
            บันทึก
          </button>
        }
      >
        <div className="space-y-3">
          {fields.map((f) => (
            <label key={f.name} className="block">
              <span className="mb-1 block text-sm font-medium">{f.label}</span>
              <input
                className="input w-full"
                type={f.type ?? 'text'}
                value={form?.[f.name] ?? ''}
                onChange={(e) => setForm((cur) => ({ ...(cur ?? {}), [f.name]: e.target.value }))}
              />
            </label>
          ))}
          {error && (
            <div role="alert" className="alert alert-error alert-soft">
              <span>{error}</span>
            </div>
          )}
        </div>
      </Modal>
    </>
  );
}

const num = (v: string | undefined) => (v && v.trim() !== '' ? Number(v) : undefined);

export const CategoriesAdminPage = () => (
  <MasterPage<Category>
    title="หมวดหมู่"
    subtitle="ประเภทของปัญหาอุปกรณ์"
    queryKey="categories"
    load={() => masterApi.categories(true)}
    columns={[
      { header: 'ชื่อ', cell: (r) => <b>{r.name}</b> },
      { header: 'รายละเอียด', cell: (r) => r.description ?? '—' },
      { header: 'ลำดับ', cell: (r) => r.sortOrder },
    ]}
    create={(b) =>
      masterApi.createCategory({
        name: b.name ?? '',
        description: b.description || null,
        sortOrder: num(b.sortOrder),
      })
    }
    update={masterApi.updateCategory}
    fields={[
      { name: 'name', label: 'ชื่อ', required: true },
      { name: 'description', label: 'รายละเอียด' },
      { name: 'sortOrder', label: 'ลำดับการแสดง', type: 'number' },
    ]}
    emptyForm={{ name: '', description: '', sortOrder: '' }}
  />
);

export const LocationsAdminPage = () => (
  <MasterPage<Location>
    title="สถานที่"
    subtitle="อาคารและห้อง"
    queryKey="locations"
    load={() => masterApi.locations(true)}
    columns={[
      { header: 'อาคาร', cell: (r) => r.building },
      { header: 'ชั้น', cell: (r) => r.floor ?? '—' },
      { header: 'ห้อง', cell: (r) => r.room },
      { header: 'ชื่อ', cell: (r) => <b>{r.name}</b> },
    ]}
    create={(b) =>
      masterApi.createLocation({
        building: b.building ?? '',
        floor: num(b.floor) ?? null,
        room: b.room ?? '',
        name: b.name ?? '',
      })
    }
    update={masterApi.updateLocation}
    fields={[
      { name: 'building', label: 'อาคาร', required: true },
      { name: 'floor', label: 'ชั้น', type: 'number' },
      { name: 'room', label: 'ห้อง', required: true },
      { name: 'name', label: 'ชื่อที่แสดง', required: true },
    ]}
    emptyForm={{ building: '', floor: '', room: '', name: '' }}
  />
);

export const DepartmentsAdminPage = () => (
  <MasterPage<Department>
    title="แผนก"
    subtitle="ใช้ในโปรไฟล์ผู้ใช้"
    queryKey="departments"
    load={() => masterApi.departments(true)}
    columns={[{ header: 'ชื่อ', cell: (r) => <b>{r.name}</b> }]}
    create={(b) => masterApi.createDepartment({ name: b.name ?? '' })}
    update={masterApi.updateDepartment}
    fields={[{ name: 'name', label: 'ชื่อ', required: true }]}
    emptyForm={{ name: '' }}
  />
);

/* ---------- SLA ---------- */
export function SlaAdminPage() {
  const qc = useQueryClient();
  const toast = useToast();
  const policies = useQuery({ queryKey: ['sla'], queryFn: masterApi.slaPolicies });
  const [edit, setEdit] = useState<SlaPolicy | null>(null);
  const [resp, setResp] = useState('');
  const [reso, setReso] = useState('');
  const [error, setError] = useState<string | null>(null);

  const save = useMutation({
    mutationFn: () => {
      if (!edit) throw new Error('ยังไม่ได้เลือกเกณฑ์');
      return masterApi.updateSla(edit.priority, {
        responseMinutes: Number(resp),
        resolutionMinutes: Number(reso),
      });
    },
    onSuccess: () => {
      toast.success('บันทึก SLA แล้ว (ใช้กับงานใหม่)');
      setEdit(null);
      void qc.invalidateQueries({ queryKey: ['sla'] });
    },
    onError: (err) => setError(errorMessage(err)),
  });

  return (
    <>
      <PageHeader title="เกณฑ์ SLA" subtitle="เป้าหมายเป็นนาทีทำการ (จ.–ศ. 08:30–16:30)" />
      {policies.isPending ? (
        <Spinner />
      ) : (
        <div className="overflow-x-auto rounded-box bg-base-100 p-2 shadow">
          <table className="table">
            <thead>
              <tr>
                <th>ความสำคัญ</th>
                <th>ตอบรับ</th>
                <th>การแก้ไข</th>
                <th>อัปเดตล่าสุด</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {policies.data?.map((p) => (
                <tr key={p.priority}>
                  <td className="font-medium">{PRIORITY_LABEL[p.priority]}</td>
                  <td>
                    {formatMinutes(p.responseMinutes)}{' '}
                    <span className="text-xs text-base-content/50">({p.responseMinutes} min)</span>
                  </td>
                  <td>
                    {formatMinutes(p.resolutionMinutes)}{' '}
                    <span className="text-xs text-base-content/50">
                      ({p.resolutionMinutes} min)
                    </span>
                  </td>
                  <td className="text-sm">{formatDateTime(p.updatedAt)}</td>
                  <td className="text-right">
                    <button
                      className="btn btn-xs btn-outline"
                      onClick={() => {
                        setEdit(p);
                        setResp(String(p.responseMinutes));
                        setReso(String(p.resolutionMinutes));
                        setError(null);
                      }}
                    >
                      แก้ไข
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <Modal
        open={edit !== null}
        title={`แก้ไข ${edit ? PRIORITY_LABEL[edit.priority] : ''}`}
        onClose={() => setEdit(null)}
        actions={
          <button
            className="btn btn-primary"
            disabled={save.isPending || !Number(resp) || !Number(reso)}
            onClick={() => {
              setError(null);
              save.mutate();
            }}
          >
            บันทึก
          </button>
        }
      >
        <div className="space-y-3">
          <label className="block">
            <span className="mb-1 block text-sm font-medium">เวลาตอบรับ (นาทีทำการ)</span>
            <input
              type="number"
              min={1}
              className="input w-full"
              value={resp}
              onChange={(e) => setResp(e.target.value)}
            />
          </label>
          <label className="block">
            <span className="mb-1 block text-sm font-medium">เวลาแก้ไข (นาทีทำการ)</span>
            <input
              type="number"
              min={1}
              className="input w-full"
              value={reso}
              onChange={(e) => setReso(e.target.value)}
            />
          </label>
          {error && (
            <div role="alert" className="alert alert-error alert-soft">
              <span>{error}</span>
            </div>
          )}
        </div>
      </Modal>
    </>
  );
}
