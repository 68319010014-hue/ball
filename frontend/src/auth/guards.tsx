import { Navigate, Outlet, useLocation } from 'react-router';
import { Spinner } from '@/components/ui/Spinner';
import type { Role } from '@/types/api';
import { useAuth } from './AuthProvider';

/** หน้าแรกของแต่ละ role */
// eslint-disable-next-line react-refresh/only-export-components
export const homePathFor = (role: Role) => (role === 'admin' ? '/dashboard' : '/tickets');

/** ต้องล็อกอินก่อน; ถ้าถูกบังคับเปลี่ยนรหัสผ่านจะพาไปหน้าเปลี่ยนรหัสเสมอ */
export function RequireAuth() {
  const { user, status } = useAuth();
  const location = useLocation();

  if (status === 'loading') return <Spinner fullScreen />;
  if (!user)
    return <Navigate to="/login" replace state={{ from: location.pathname + location.search }} />;
  if (user.mustChangePassword && location.pathname !== '/change-password') {
    return <Navigate to="/change-password" replace />;
  }
  return <Outlet />;
}

/** จำกัดตาม role (backend ตรวจซ้ำเสมอ — อันนี้แค่ซ่อนหน้าที่ไม่ใช่ของเขา) */
export function RequireRole({ roles }: { roles: Role[] }) {
  const { user } = useAuth();
  if (!user || !roles.includes(user.role)) return <Navigate to="/" replace />;
  return <Outlet />;
}

/** หน้า login/register: ล็อกอินอยู่แล้วให้ไปหน้าแรก */
export function GuestOnly() {
  const { user, status } = useAuth();
  if (status === 'loading') return <Spinner fullScreen />;
  if (user) return <Navigate to={homePathFor(user.role)} replace />;
  return <Outlet />;
}
