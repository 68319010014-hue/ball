import { zodResolver } from '@hookform/resolvers/zod';
import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { useNavigate } from 'react-router';
import { z } from 'zod';
import { authApi, masterApi } from '@/api/services';
import { useAuth } from '@/auth/AuthProvider';
import { homePathFor } from '@/auth/guards';
import { FormField } from '@/components/ui/FormField';
import { ErrorAlert, PageHeader } from '@/components/ui/Misc';
import { useToast } from '@/components/ui/Toast';
import { applyApiError } from '@/lib/forms';

const passwordRule = z
  .string()
  .min(8, 'อย่างน้อย 8 ตัวอักษร')
  .refine((v) => /[A-Za-z]/.test(v) && /\d/.test(v), 'ต้องมีทั้งตัวอักษรและตัวเลข');

const changeSchema = z
  .object({
    currentPassword: z.string().min(1, 'กรอกรหัสผ่านปัจจุบัน'),
    newPassword: passwordRule,
    confirm: z.string(),
  })
  .refine((v) => v.newPassword === v.confirm, {
    path: ['confirm'],
    message: 'รหัสผ่านไม่ตรงกัน',
  });

export function ChangePasswordPage() {
  const { user, setSession } = useAuth();
  const navigate = useNavigate();
  const toast = useToast();
  const [formError, setFormError] = useState<string | null>(null);
  const {
    register,
    handleSubmit,
    setError,
    reset,
    formState: { errors, isSubmitting },
  } = useForm({ resolver: zodResolver(changeSchema) });

  const onSubmit = handleSubmit(async (v) => {
    setFormError(null);
    try {
      const session = await authApi.changePassword({
        currentPassword: v.currentPassword,
        newPassword: v.newPassword,
      });
      setSession(session); // รับ session ใหม่ (session เดิมถูกยกเลิกทั้งหมด)
      toast.success('เปลี่ยนรหัสผ่านแล้ว');
      reset();
      if (user?.mustChangePassword)
        void navigate(homePathFor(session.user.role), { replace: true });
    } catch (err) {
      setFormError(applyApiError(err, setError));
    }
  });

  return (
    <div className="mx-auto max-w-lg">
      <PageHeader
        title="เปลี่ยนรหัสผ่าน"
        subtitle={user?.mustChangePassword ? 'ต้องตั้งรหัสผ่านใหม่ก่อนใช้งานต่อ' : undefined}
      />
      <form onSubmit={(e) => void onSubmit(e)} className="card bg-base-100 p-6 shadow" noValidate>
        {formError && <ErrorAlert message={formError} />}
        <FormField label="รหัสผ่านปัจจุบัน" required error={errors.currentPassword?.message}>
          <input
            type="password"
            autoComplete="current-password"
            className="input w-full"
            {...register('currentPassword')}
          />
        </FormField>
        <FormField
          label="รหัสผ่านใหม่"
          required
          hint="อย่างน้อย 8 ตัวอักษร ประกอบด้วยตัวอักษรและตัวเลข"
          error={errors.newPassword?.message}
        >
          <input
            type="password"
            autoComplete="new-password"
            className="input w-full"
            {...register('newPassword')}
          />
        </FormField>
        <FormField label="ยืนยันรหัสผ่านใหม่" required error={errors.confirm?.message}>
          <input
            type="password"
            autoComplete="new-password"
            className="input w-full"
            {...register('confirm')}
          />
        </FormField>
        <button className="btn btn-primary mt-4" disabled={isSubmitting}>
          บันทึกรหัสผ่านใหม่
        </button>
      </form>
    </div>
  );
}

const profileSchema = z.object({
  fullName: z.string().trim().min(2, 'กรอกชื่อ-นามสกุล'),
  phone: z
    .string()
    .trim()
    .regex(/^([0-9+\-\s]{6,20})?$/, 'เบอร์โทรไม่ถูกต้อง'),
  departmentId: z.string(),
});

export function ProfilePage() {
  const { user, setUser } = useAuth();
  const toast = useToast();
  const [formError, setFormError] = useState<string | null>(null);
  const departments = useQuery({
    queryKey: ['departments'],
    queryFn: () => masterApi.departments(),
  });
  const {
    register,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm({
    resolver: zodResolver(profileSchema),
    values: {
      fullName: user?.fullName ?? '',
      phone: user?.phone ?? '',
      departmentId: user?.departmentId ? String(user.departmentId) : '',
    },
  });

  const onSubmit = handleSubmit(async (v) => {
    setFormError(null);
    try {
      const updated = await authApi.updateMe({
        fullName: v.fullName,
        phone: v.phone || null,
        departmentId: v.departmentId ? Number(v.departmentId) : null,
      });
      setUser(updated);
      toast.success('บันทึกโปรไฟล์แล้ว');
    } catch (err) {
      setFormError(applyApiError(err, setError));
    }
  });

  return (
    <div className="mx-auto max-w-lg">
      <PageHeader title="โปรไฟล์" subtitle={user?.email} />
      <form onSubmit={(e) => void onSubmit(e)} className="card bg-base-100 p-6 shadow" noValidate>
        {formError && <ErrorAlert message={formError} />}
        <FormField label="ชื่อ-นามสกุล" required error={errors.fullName?.message}>
          <input className="input w-full" {...register('fullName')} />
        </FormField>
        <FormField label="เบอร์โทร" error={errors.phone?.message}>
          <input className="input w-full" {...register('phone')} />
        </FormField>
        <FormField label="แผนก">
          <select className="select w-full" {...register('departmentId')}>
            <option value="">— ไม่ระบุ —</option>
            {departments.data?.map((d) => (
              <option key={d.id} value={d.id}>
                {d.name}
              </option>
            ))}
          </select>
        </FormField>
        <button className="btn btn-primary mt-4" disabled={isSubmitting}>
          บันทึกการแก้ไข
        </button>
      </form>
    </div>
  );
}
