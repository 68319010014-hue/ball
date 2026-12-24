import { BrowserRouter, Navigate, Route, Routes } from 'react-router';
import { useAuth } from '@/auth/AuthProvider';
import { GuestOnly, homePathFor, RequireAuth, RequireRole } from '@/auth/guards';
import { AppLayout } from '@/components/layout/AppLayout';
import { ChangePasswordPage, ProfilePage } from '@/pages/AccountPages';
import {
  CategoriesAdminPage,
  DepartmentsAdminPage,
  LocationsAdminPage,
  SlaAdminPage,
  UsersAdminPage,
} from '@/pages/AdminPages';
import { AssetDetailPage, AssetsPage } from '@/pages/AssetsPages';
import { LoginPage, RegisterPage } from '@/pages/AuthPages';
import DashboardPage from '@/pages/DashboardPage';
import NewTicketPage from '@/pages/NewTicketPage';
import NotFound from '@/pages/NotFound';
import TicketDetailPage from '@/pages/TicketDetailPage';
import TicketsPage from '@/pages/TicketsPage';

function HomeRedirect() {
  const { user } = useAuth();
  return <Navigate to={user ? homePathFor(user.role) : '/login'} replace />;
}

/** แผนที่หน้าทั้งหมด: guard ซ้อนกัน GuestOnly / RequireAuth → AppLayout → RequireRole */
export default function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route element={<GuestOnly />}>
          <Route path="/login" element={<LoginPage />} />
          <Route path="/register" element={<RegisterPage />} />
        </Route>
        <Route element={<RequireAuth />}>
          <Route element={<AppLayout />}>
            <Route index element={<HomeRedirect />} />
            <Route path="/tickets" element={<TicketsPage />} />
            <Route element={<RequireRole roles={['user']} />}>
              <Route path="/tickets/new" element={<NewTicketPage />} />
            </Route>
            <Route path="/tickets/:id" element={<TicketDetailPage />} />
            <Route path="/profile" element={<ProfilePage />} />
            <Route path="/change-password" element={<ChangePasswordPage />} />
            <Route element={<RequireRole roles={['technician', 'admin']} />}>
              <Route path="/assets" element={<AssetsPage />} />
              <Route path="/assets/:id" element={<AssetDetailPage />} />
            </Route>
            <Route element={<RequireRole roles={['admin']} />}>
              <Route path="/dashboard" element={<DashboardPage />} />
              <Route path="/admin/users" element={<UsersAdminPage />} />
              <Route path="/admin/categories" element={<CategoriesAdminPage />} />
              <Route path="/admin/locations" element={<LocationsAdminPage />} />
              <Route path="/admin/departments" element={<DepartmentsAdminPage />} />
              <Route path="/admin/sla" element={<SlaAdminPage />} />
            </Route>
            <Route path="*" element={<NotFound />} />
          </Route>
        </Route>
      </Routes>
    </BrowserRouter>
  );
}
