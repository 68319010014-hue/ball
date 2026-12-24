import {
  BarChart3,
  Boxes,
  ClipboardList,
  KeyRound,
  LogOut,
  MapPin,
  Menu,
  PlusCircle,
  Tags,
  Timer,
  UserCircle,
  Users,
  Wrench,
  Building2,
} from 'lucide-react';
import type { ReactNode } from 'react';
import { NavLink, Outlet, useNavigate } from 'react-router';
import { useAuth } from '@/auth/AuthProvider';
import type { Role } from '@/types/api';
import { ThemeToggle } from './ThemeToggle';

interface NavItem {
  to: string;
  label: string;
  icon: ReactNode;
  roles: Role[];
}

const NAV: NavItem[] = [
  {
    to: '/dashboard',
    label: 'แดชบอร์ด',
    icon: <BarChart3 className="size-5" />,
    roles: ['admin'],
  },
  {
    to: '/tickets',
    label: 'งานแจ้งซ่อม',
    icon: <ClipboardList className="size-5" />,
    roles: ['user', 'technician', 'admin'],
  },
  {
    to: '/assets',
    label: 'ครุภัณฑ์',
    icon: <Boxes className="size-5" />,
    roles: ['technician', 'admin'],
  },
];
const ADMIN_NAV: NavItem[] = [
  { to: '/admin/users', label: 'ผู้ใช้', icon: <Users className="size-5" />, roles: ['admin'] },
  {
    to: '/admin/categories',
    label: 'หมวดหมู่',
    icon: <Tags className="size-5" />,
    roles: ['admin'],
  },
  {
    to: '/admin/locations',
    label: 'สถานที่',
    icon: <MapPin className="size-5" />,
    roles: ['admin'],
  },
  {
    to: '/admin/departments',
    label: 'แผนก',
    icon: <Building2 className="size-5" />,
    roles: ['admin'],
  },
  { to: '/admin/sla', label: 'เกณฑ์ SLA', icon: <Timer className="size-5" />, roles: ['admin'] },
];

const ROLE_LABEL: Record<Role, string> = {
  user: 'ผู้แจ้ง',
  technician: 'ช่าง',
  admin: 'ผู้ดูแลระบบ',
};

/** โครงหน้า: DaisyUI drawer (เมนูซ้าย พับเก็บในมือถือ) + navbar ด้านบน */
export function AppLayout() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  if (!user) return null;

  const closeDrawer = () => {
    const toggle = document.getElementById('app-drawer') as HTMLInputElement | null;
    if (toggle) toggle.checked = false;
  };

  const renderItems = (items: NavItem[]) =>
    items
      .filter((i) => i.roles.includes(user.role))
      .map((i) => (
        <li key={i.to}>
          <NavLink
            to={i.to}
            end={i.to === '/tickets'}
            onClick={closeDrawer}
            className={({ isActive }) => (isActive ? 'menu-active' : '')}
          >
            {i.icon}
            {i.label}
          </NavLink>
        </li>
      ));

  return (
    <div className="drawer lg:drawer-open">
      <input id="app-drawer" type="checkbox" className="drawer-toggle" />
      <div className="drawer-content flex min-h-screen flex-col bg-base-200">
        <div className="navbar sticky top-0 z-10 bg-base-100 shadow-sm">
          <div className="flex-none lg:hidden">
            <label htmlFor="app-drawer" className="btn btn-ghost btn-square" aria-label="เปิดเมนู">
              <Menu className="size-5" />
            </label>
          </div>
          <div className="flex-1 px-2 font-semibold lg:hidden">ระบบแจ้งซ่อม IT</div>
          <div className="flex flex-1 justify-end gap-1">
            <ThemeToggle />
            <div className="dropdown dropdown-end">
              <div tabIndex={0} role="button" className="btn btn-ghost">
                <UserCircle className="size-5" />
                <span className="hidden sm:inline">{user.fullName}</span>
                <span className="badge badge-primary badge-soft hidden md:inline-flex">
                  {ROLE_LABEL[user.role]}
                </span>
              </div>
              <ul
                tabIndex={0}
                className="menu dropdown-content z-20 mt-2 w-56 rounded-box bg-base-100 p-2 shadow"
              >
                <li className="menu-title">{ROLE_LABEL[user.role]}</li>
                <li>
                  <NavLink to="/profile">
                    <UserCircle className="size-4" />
                    โปรไฟล์
                  </NavLink>
                </li>
                <li>
                  <NavLink to="/change-password">
                    <KeyRound className="size-4" />
                    เปลี่ยนรหัสผ่าน
                  </NavLink>
                </li>
                <li>
                  <button onClick={() => void logout().then(() => navigate('/login'))}>
                    <LogOut className="size-4" />
                    ออกจากระบบ
                  </button>
                </li>
              </ul>
            </div>
          </div>
        </div>
        <main className="mx-auto w-full max-w-7xl flex-1 p-4 sm:p-6">
          <Outlet />
        </main>
      </div>

      <div className="drawer-side z-20">
        <label htmlFor="app-drawer" aria-label="ปิดเมนู" className="drawer-overlay" />
        <aside className="flex min-h-full w-64 flex-col bg-base-100">
          <div className="flex items-center gap-2 px-6 py-5 text-xl font-bold text-primary">
            <Wrench className="size-6" />
            แจ้งซ่อม IT
          </div>
          {user.role === 'user' && (
            <div className="px-4 pb-2">
              <NavLink
                to="/tickets/new"
                onClick={closeDrawer}
                className="btn btn-primary btn-block text-base"
              >
                <PlusCircle className="size-5" />
                แจ้งซ่อมใหม่
              </NavLink>
            </div>
          )}
          <ul className="menu menu-lg w-full flex-1 gap-1 px-3">
            {renderItems(NAV)}
            {user.role === 'admin' && <li className="menu-title mt-4">การดูแลระบบ</li>}
            {renderItems(ADMIN_NAV)}
          </ul>
          <p className="p-4 text-xs text-base-content/50">วิทยาลัยสมมติ — ระบบตัวอย่าง</p>
        </aside>
      </div>
    </div>
  );
}
