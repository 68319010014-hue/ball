import { zodResolver } from '@hookform/resolvers/zod';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { useNavigate } from 'react-router';
import { z } from 'zod';
import { masterApi, ticketsApi } from '@/api/services';
import { PriorityBadge } from '@/components/ui/Badges';
import { FormField } from '@/components/ui/FormField';
import { ErrorAlert, PageHeader } from '@/components/ui/Misc';
import { useToast } from '@/components/ui/Toast';
import { applyApiError } from '@/lib/forms';
import { formatMinutes, IMPACT_HELP, previewPriority, URGENCY_HELP } from '@/lib/format';
import type { Level } from '@/types/api';

const LEVELS: Level[] = ['low', 'medium', 'high'];
const IMPACT_TITLE: Record<Level, string> = { low: 'น้อย', medium: 'ปานกลาง', high: 'มาก' };
const URGENCY_TITLE: Record<Level, string> = { low: 'ไม่เร่งด่วน', medium: 'ติดขัด', high: 'เร่งด่วนมาก' };
const MAX_FILES = 5;
const MAX_BYTES = 5 * 1024 * 1024;

const schema = z.object({
  locationId: z.string().min(1, 'เลือกสถานที่'),
  assetId: z.string(),
  categoryId: z.string().min(1, 'เลือกหมวดหมู่'),
  title: z.string().trim().min(3, 'หัวข้อสั้นเกินไป').max(200),
  description: z.string().trim().min(5, 'กรุณาอธิบายปัญหา'),
  impact: z.enum(['low', 'medium', 'high']),
  urgency: z.enum(['low', 'medium', 'high']),
});

export default function NewTicketPage() {
  const navigate = useNavigate();
  const toast = useToast();
  const queryClient = useQueryClient();
  const [formError, setFormError] = useState<string | null>(null);
  const [files, setFiles] = useState<File[]>([]);
  const [fileError, setFileError] = useState<string | null>(null);

  const locations = useQuery({ queryKey: ['locations'], queryFn: () => masterApi.locations() });
  const categories = useQuery({ queryKey: ['categories'], queryFn: () => masterApi.categories() });
  const sla = useQuery({ queryKey: ['sla'], queryFn: masterApi.slaPolicies });

  const {
    register,
    handleSubmit,
    watch,
    setValue,
    setError,
    formState: { errors, isSubmitting },
  } = useForm({
    resolver: zodResolver(schema),
    defaultValues: {
      locationId: '',
      assetId: '',
      categoryId: '',
      title: '',
      description: '',
      impact: 'low' as Level,
      urgency: 'low' as Level,
    },
  });

  const locationId = watch('locationId');
  const impact = watch('impact');
  const urgency = watch('urgency');
  const priority = previewPriority(impact, urgency);
  const policy = sla.data?.find((p) => p.priority === priority);

  // เลือกสถานที่ → แสดงเฉพาะครุภัณฑ์ในห้องนั้น; เลือกครุภัณฑ์ → เติมหมวดหมู่ให้อัตโนมัติ
  const assets = useQuery({
    queryKey: ['assets', 'by-location', locationId],
    queryFn: () => masterApi.assets({ locationId, pageSize: 100 }),
    enabled: Boolean(locationId),
  });

  const onPickFiles = (list: FileList | null) => {
    setFileError(null);
    const picked = [...(list ?? [])];
    const bad = picked.find(
      (f) => !['image/jpeg', 'image/png', 'image/webp'].includes(f.type) || f.size > MAX_BYTES,
    );
    if (bad) return setFileError(`"${bad.name}" ใช้ไม่ได้ (รองรับ jpg, png, webp ไม่เกิน 5 MB)`);
    if (files.length + picked.length > MAX_FILES)
      return setFileError(`แนบรูปได้ไม่เกิน ${MAX_FILES} รูป`);
    setFiles([...files, ...picked]);
  };

  const onSubmit = handleSubmit(async (v) => {
    setFormError(null);
    try {
      const ticket = await ticketsApi.create({
        title: v.title,
        description: v.description,
        categoryId: Number(v.categoryId),
        locationId: Number(v.locationId),
        assetId: v.assetId ? Number(v.assetId) : null,
        impact: v.impact,
        urgency: v.urgency,
      });
      // แนบรูปหลังสร้างสำเร็จ (ถ้ารูปไหนพลาด ticket ก็ถูกสร้างแล้ว แจ้งผู้ใช้และไปหน้า ticket ได้เลย)
      let failed = 0;
      for (const file of files) {
        try {
          await ticketsApi.uploadAttachment(ticket.id, file);
        } catch {
          failed += 1;
        }
      }
      await queryClient.invalidateQueries({ queryKey: ['tickets'] });
      if (failed) toast.error(`${ticket.ticketNo} ถูกสร้างแล้ว แต่ ${failed} รูปอัปโหลดไม่สำเร็จ`);
      else toast.success(`${ticket.ticketNo} สร้างแล้ว`);
      void navigate(`/tickets/${ticket.id}`);
    } catch (err) {
      setFormError(applyApiError(err, setError));
    }
  });

  const optionCard =
    'flex cursor-pointer gap-3 rounded-field border-2 border-base-300 p-3 transition hover:border-primary/50 has-checked:border-primary has-checked:bg-primary/10';
  const section = 'card bg-base-100 p-5 shadow sm:p-6';
  const heading = 'mb-3 flex items-center gap-3 text-lg font-semibold';
  const num =
    'flex size-8 items-center justify-center rounded-full bg-primary text-primary-content';

  return (
    <div className="mx-auto max-w-3xl">
      <PageHeader title="แจ้งซ่อม" subtitle="กรอก 3 ขั้นตอนง่าย ๆ ช่างจะรับงานไปดำเนินการ" />
      <form onSubmit={(e) => void onSubmit(e)} className="space-y-5" noValidate>
        {formError && <ErrorAlert message={formError} />}

        <section className={section}>
          <h2 className={heading}>
            <span className={num}>1</span>เสียที่ไหน อะไรเสีย
          </h2>
          <FormField label="สถานที่ (ห้อง)" required error={errors.locationId?.message}>
            <select
              className="select w-full"
              {...register('locationId', { onChange: () => setValue('assetId', '') })}
            >
              <option value="">— เลือกห้อง —</option>
              {locations.data?.map((l) => (
                <option key={l.id} value={l.id}>
                  {l.building} · {l.room} · {l.name}
                </option>
              ))}
            </select>
          </FormField>
          <FormField
            label="ครุภัณฑ์ที่เสีย (ไม่บังคับ)"
            hint={locationId ? 'ครุภัณฑ์ที่ลงทะเบียนในห้องนี้' : 'เลือกสถานที่ก่อน'}
            error={errors.assetId?.message}
          >
            <select
              className="select w-full"
              disabled={!locationId}
              {...register('assetId', {
                onChange: (e: { target: { value: string } }) => {
                  const asset = assets.data?.data.find((a) => String(a.id) === e.target.value);
                  if (asset)
                    setValue('categoryId', String(asset.categoryId), { shouldValidate: true });
                },
              })}
            >
              <option value="">— ไม่มีในรายการ / ไม่แน่ใจ —</option>
              {assets.data?.data.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.assetTag} · {a.name}
                </option>
              ))}
            </select>
          </FormField>
          <FormField label="หมวดหมู่ปัญหา" required error={errors.categoryId?.message}>
            <select className="select w-full" {...register('categoryId')}>
              <option value="">— เลือก —</option>
              {categories.data?.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </FormField>
        </section>

        <section className={section}>
          <h2 className={heading}>
            <span className={num}>2</span>อาการที่พบ
          </h2>
          <FormField label="หัวข้อสั้น ๆ" required error={errors.title?.message}>
            <input
              className="input w-full"
              placeholder="เช่น เปิดคอมพิวเตอร์ไม่ติด"
              {...register('title')}
            />
          </FormField>
          <FormField label="รายละเอียด" required error={errors.description?.message}>
            <textarea
              className="textarea h-28 w-full"
              placeholder="เกิดอะไรขึ้น? เป็นตั้งแต่เมื่อไหร่? ลองแก้อะไรไปบ้าง?"
              {...register('description')}
            />
          </FormField>
          <FormField
            label={`รูปภาพ (ไม่บังคับ สูงสุด ${MAX_FILES} รูป jpg/png/webp รูปละไม่เกิน 5 MB)`}
            error={fileError ?? undefined}
          >
            <input
              type="file"
              accept="image/jpeg,image/png,image/webp"
              multiple
              className="file-input w-full"
              onChange={(e) => {
                onPickFiles(e.target.files);
                e.target.value = '';
              }}
            />
          </FormField>
          {files.length > 0 && (
            <ul className="flex flex-wrap gap-2">
              {files.map((f, i) => (
                <li key={`${f.name}-${i}`} className="badge badge-lg badge-outline gap-2">
                  {f.name}
                  <button
                    type="button"
                    aria-label={`ลบ ${f.name}`}
                    onClick={() => setFiles(files.filter((_, j) => j !== i))}
                  >
                    ✕
                  </button>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className={section}>
          <h2 className={heading}>
            <span className={num}>3</span>เร่งด่วนแค่ไหน
          </h2>
          <p className="mb-2 font-medium">กระทบกี่คน?</p>
          <div className="mb-4 grid gap-2 sm:grid-cols-3">
            {LEVELS.map((l) => (
              <label key={l} className={optionCard}>
                <input
                  type="radio"
                  value={l}
                  className="radio radio-primary mt-1"
                  {...register('impact')}
                />
                <span>
                  <b className="block">{IMPACT_TITLE[l]}</b>
                  <span className="text-sm text-base-content/70">{IMPACT_HELP[l]}</span>
                </span>
              </label>
            ))}
          </div>
          <p className="mb-2 font-medium">งานติดขัดแค่ไหน?</p>
          <div className="grid gap-2 sm:grid-cols-3">
            {LEVELS.map((l) => (
              <label key={l} className={optionCard}>
                <input
                  type="radio"
                  value={l}
                  className="radio radio-primary mt-1"
                  {...register('urgency')}
                />
                <span>
                  <b className="block">{URGENCY_TITLE[l]}</b>
                  <span className="text-sm text-base-content/70">{URGENCY_HELP[l]}</span>
                </span>
              </label>
            ))}
          </div>

          <div className="alert alert-info alert-soft mt-5">
            <div>
              <p className="flex flex-wrap items-center gap-2 font-medium">
                ระบบจัดระดับความสำคัญให้: <PriorityBadge priority={priority} />
              </p>
              {policy && (
                <p className="text-sm">
                  เป้าหมาย: ช่างรับงานภายใน {formatMinutes(policy.responseMinutes)} และแก้ไขเสร็จภายใน{' '}
                  {formatMinutes(policy.resolutionMinutes)} (นับเฉพาะเวลาทำการ จ.–ศ. 08:30–16:30)
                </p>
              )}
            </div>
          </div>
        </section>

        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <button type="button" className="btn btn-ghost" onClick={() => void navigate(-1)}>
            ยกเลิก
          </button>
          <button className="btn btn-primary btn-lg" disabled={isSubmitting}>
            {isSubmitting && <span className="loading loading-spinner loading-sm" />}
            ส่งเรื่องแจ้งซ่อม
          </button>
        </div>
      </form>
    </div>
  );
}
