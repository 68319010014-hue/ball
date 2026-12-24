import { zodResolver } from '@hookform/resolvers/zod';
import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { Link, useLocation, useNavigate } from 'react-router';
import { z } from 'zod';
import { authApi, masterApi } from '@/api/services';
import { homePathFor } from '@/auth/guards';
import { useAuth } from '@/auth/AuthProvider';
import { ThemeToggle } from '@/components/layout/ThemeToggle';
import { ErrorAlert } from '@/components/ui/Misc';
import { FormField } from '@/components/ui/FormField';
import { useToast } from '@/components/ui/Toast';
import { applyApiError } from '@/lib/forms';
import { Wrench } from 'lucide-react';

function AuthShell({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="flex min-h-screen items-center justify-center bg-base-200 p-4">
      <div className="absolute right-4 top-4">
        <ThemeToggle />
      </div>
      <div className="w-full max-w-md">
        <div className="mb-6 flex flex-col items-center gap-2 text-primary">
          <Wrench className="size-10" />
          <span className="text-xl font-bold">ระบบแจ้งซ่อม IT</span>
        </div>
        <div className="card bg-base-100 shadow-xl">
          <div className="card-body">
            <h1 className="card-title text-2xl">{title}</h1>
            {children}
          </div>
        </div>
      </div>
    </div>
  );
}

const passwordRule = z
  .string()
  .min(8, 'อย่างน้อย 8 ตัวอักษร')
  .refine((v) => /[A-Za-z]/.test(v) && /\d/.test(v), 'ต้องมีทั้งตัวอักษรและตัวเลข');

// ---------- Login ----------
const loginSchema = z.object({
  email: z.string().email('กรอกอีเมลให้ถูกต้อง'),
  password: z.string().min(1, 'กรอกรหัสผ่าน'),
});

const DEMO_PASSWORD = 'Demo@1234';
const DEMO_ACCOUNTS = [
  { role: 'ผู้ดูแลระบบ', email: 'admin@vc-demo.example' },
  { role: 'ช่าง', email: 'tech1@vc-demo.example' },
  { role: 'ผู้ใช้งาน', email: 'user01@vc-demo.example' },
];

export function LoginPage() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [formError, setFormError] = useState<string | null>(null);
  const {
    register,
    handleSubmit,
    setError,
    setValue,
    formState: { errors, isSubmitting },
  } = useForm({ resolver: zodResolver(loginSchema) });

  const onSubmit = handleSubmit(async (values) => {
    setFormError(null);
    try {
      const user = await login(values.email.trim().toLowerCase(), values.password);
      const from = (location.state as { from?: string } | null)?.from;
      void navigate(
        user.mustChangePassword ? '/change-password' : (from ?? homePathFor(user.role)),
        { replace: true },
      );
    } catch (err) {
      setFormError(applyApiError(err, setError));
    }
  });

  return (
    <AuthShell title="เข้าสู่ระบบ">
      <form onSubmit={(e) => void onSubmit(e)} className="space-y-1" noValidate>
        {formError && <ErrorAlert message={formError} />}
        <FormField label="อีเมล" error={errors.email?.message}>
          <input
            type="email"
            autoComplete="username"
            className="input w-full"
            {...register('email')}
          />
        </FormField>
        <FormField label="รหัสผ่าน" error={errors.password?.message}>
          <input
            type="password"
            autoComplete="current-password"
            className="input w-full"
            {...register('password')}
          />
        </FormField>
        <button className="btn btn-primary mt-3 w-full" disabled={isSubmitting}>
          {isSubmitting && <span className="loading loading-spinner loading-sm" />}เข้าสู่ระบบ
        </button>
      </form>
      <div className="mt-4 rounded-box bg-base-200 p-3 text-sm">
        <p className="mb-2 font-medium">บัญชีทดลอง (กดเพื่อกรอกให้อัตโนมัติ)</p>
        <div className="flex flex-col gap-1">
          {DEMO_ACCOUNTS.map((a) => (
            <button
              key={a.email}
              type="button"
              className="btn btn-sm btn-ghost justify-between"
              onClick={() => {
                setValue('email', a.email);
                setValue('password', DEMO_PASSWORD);
              }}
            >
              <span className="font-semibold">{a.role}</span>
              <span className="font-mono text-xs">{a.email}</span>
            </button>
          ))}
        </div>
        <p className="mt-2 text-xs text-base-content/60">
          รหัสผ่านของทุกบัญชีทดลอง: <code>{DEMO_PASSWORD}</code>
        </p>
      </div>
      <p className="mt-2 text-center text-sm">
        ยังไม่มีบัญชี?{' '}
        <Link to="/register" className="link link-primary">
          สมัครสมาชิก
        </Link>
      </p>
    </AuthShell>
  );
}

// ---------- Register ----------
const registerSchema = z
  .object({
    fullName: z.string().trim().min(2, 'กรอกชื่อ-นามสกุล'),
    email: z.string().email('กรอกอีเมลให้ถูกต้อง'),
    phone: z
      .string()
      .trim()
      .regex(/^([0-9+\-\s]{6,20})?$/, 'เบอร์โทรไม่ถูกต้อง'),
    departmentId: z.string(),
    password: passwordRule,
    confirm: z.string(),
  })
  .refine((v) => v.password === v.confirm, {
    path: ['confirm'],
    message: 'รหัสผ่านไม่ตรงกัน',
  });

export function RegisterPage() {
  const navigate = useNavigate();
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
  } = useForm({ resolver: zodResolver(registerSchema) });

  const onSubmit = handleSubmit(async (v) => {
    setFormError(null);
    try {
      await authApi.register({
        email: v.email.trim().toLowerCase(),
        password: v.password,
        fullName: v.fullName,
        ...(v.phone && { phone: v.phone }),
        departmentId: v.departmentId ? Number(v.departmentId) : null,
      });
      toast.success('สมัครสมาชิกสำเร็จ กรุณาเข้าสู่ระบบ');
      void navigate('/login');
    } catch (err) {
      setFormError(applyApiError(err, setError));
    }
  });

  return (
    <AuthShell title="สมัครสมาชิก">
      <form onSubmit={(e) => void onSubmit(e)} className="space-y-1" noValidate>
        {formError && <ErrorAlert message={formError} />}
        <FormField label="ชื่อ-นามสกุล" required error={errors.fullName?.message}>
          <input className="input w-full" {...register('fullName')} />
        </FormField>
        <FormField label="อีเมล" required error={errors.email?.message}>
          <input type="email" className="input w-full" {...register('email')} />
        </FormField>
        <FormField label="เบอร์โทร" error={errors.phone?.message}>
          <input className="input w-full" {...register('phone')} />
        </FormField>
        <FormField label="แผนก" error={errors.departmentId?.message}>
          <select className="select w-full" {...register('departmentId')}>
            <option value="">— เลือก —</option>
            {departments.data?.map((d) => (
              <option key={d.id} value={d.id}>
                {d.name}
              </option>
            ))}
          </select>
        </FormField>
        <FormField
          label="รหัสผ่าน"
          required
          hint="อย่างน้อย 8 ตัวอักษร ประกอบด้วยตัวอักษรและตัวเลข"
          error={errors.password?.message}
        >
          <input
            type="password"
            autoComplete="new-password"
            className="input w-full"
            {...register('password')}
          />
        </FormField>
        <FormField label="ยืนยันรหัสผ่าน" required error={errors.confirm?.message}>
          <input
            type="password"
            autoComplete="new-password"
            className="input w-full"
            {...register('confirm')}
          />
        </FormField>
        <button className="btn btn-primary mt-3 w-full" disabled={isSubmitting}>
          {isSubmitting && <span className="loading loading-spinner loading-sm" />}สมัครสมาชิก
        </button>
      </form>
      <p className="mt-2 text-center text-sm">
        มีบัญชีอยู่แล้ว?{' '}
        <Link to="/login" className="link link-primary">
          เข้าสู่ระบบ
        </Link>
      </p>
    </AuthShell>
  );
}
