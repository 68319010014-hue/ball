import type {
  AdminUser,
  Asset,
  AssetDetail,
  AssetSummary,
  Attachment,
  Category,
  DashboardSummary,
  Department,
  Level,
  Location,
  Page,
  Priority,
  Role,
  Session,
  SlaPolicy,
  Technician,
  TechnicianStat,
  Ticket,
  TicketAction,
  TicketComment,
  TicketDetail,
  TicketEvent,
  TopAsset,
  TrendPoint,
  User,
  HoldReason,
} from '@/types/api';
import { api, request } from './client';

/** ฟังก์ชันเรียก API แยกตามหัวข้อ — หน้าเว็บเรียกผ่านที่นี่ ไม่ยิง fetch เอง */

export const authApi = {
  login: (email: string, password: string) =>
    request<Session>('/auth/login', { method: 'POST', body: { email, password }, auth: false }),
  register: (body: {
    email: string;
    password: string;
    fullName: string;
    phone?: string;
    departmentId?: number | null;
  }) => request<User>('/auth/register', { method: 'POST', body, auth: false }),
  logout: () => request<void>('/auth/logout', { method: 'POST', body: {}, auth: false }),
  me: () => api.get<User>('/auth/me'),
  updateMe: (body: { fullName?: string; phone?: string | null; departmentId?: number | null }) =>
    api.patch<User>('/auth/me', body),
  changePassword: (body: { currentPassword: string; newPassword: string }) =>
    api.post<Session>('/auth/change-password', body),
};

export interface TicketFilters {
  page?: number;
  pageSize?: number;
  view?: 'queue' | 'mine';
  q?: string;
  status?: string;
  categoryId?: number | string;
  locationId?: number | string;
  priority?: string;
  assigneeId?: string;
  overdue?: boolean | string;
  sort?: string;
  order?: 'asc' | 'desc';
}

export interface CreateTicketInput {
  title: string;
  description: string;
  categoryId: number;
  locationId: number;
  assetId?: number | null;
  impact: Level;
  urgency: Level;
}

export const ticketsApi = {
  list: (filters: TicketFilters) => api.get<Page<Ticket>>('/tickets', { ...filters }),
  get: (id: string) => api.get<TicketDetail>(`/tickets/${id}`),
  create: (body: CreateTicketInput) => api.post<TicketDetail>('/tickets', body),
  update: (id: string, body: Partial<CreateTicketInput>) =>
    api.patch<TicketDetail>(`/tickets/${id}`, body),
  act: (id: string, action: TicketAction, body?: Record<string, unknown>) =>
    api.post<TicketDetail>(`/tickets/${id}/${action}`, body),
  changePriority: (id: string, priority: Priority, reason: string) =>
    api.patch<TicketDetail>(`/tickets/${id}/priority`, { priority, reason }),
  events: (id: string) => api.get<TicketEvent[]>(`/tickets/${id}/events`),
  comments: (id: string) => api.get<TicketComment[]>(`/tickets/${id}/comments`),
  addComment: (id: string, body: string, visibility: 'public' | 'internal') =>
    api.post<TicketComment>(`/tickets/${id}/comments`, { body, visibility }),
  attachments: (id: string) => api.get<Attachment[]>(`/tickets/${id}/attachments`),
  /** อัปโหลดรูป 3 ขั้น: ขอ URL → PUT ไฟล์ตรงเข้า Storage → ยืนยันกับ backend */
  async uploadAttachment(id: string, file: File): Promise<Attachment> {
    const target = await api.post<{ storagePath: string; uploadUrl: string }>(
      `/tickets/${id}/attachments/upload-url`,
      {
        fileName: file.name,
        mimeType: file.type,
        sizeBytes: file.size,
      },
    );
    const put = await fetch(target.uploadUrl, {
      method: 'PUT',
      headers: { 'Content-Type': file.type },
      body: file,
    });
    if (!put.ok) throw new Error('อัปโหลดรูปไม่สำเร็จ');
    return api.post<Attachment>(`/tickets/${id}/attachments`, {
      storagePath: target.storagePath,
      fileName: file.name,
    });
  },
};

export const masterApi = {
  departments: (includeInactive = false) =>
    api.get<Department[]>('/departments', { includeInactive }),
  createDepartment: (body: { name: string; isActive?: boolean }) =>
    api.post<Department>('/departments', body),
  updateDepartment: (id: number, body: Partial<Department>) =>
    api.patch<Department>(`/departments/${id}`, body),
  categories: (includeInactive = false) => api.get<Category[]>('/categories', { includeInactive }),
  createCategory: (body: { name: string; description?: string | null; sortOrder?: number }) =>
    api.post<Category>('/categories', body),
  updateCategory: (id: number, body: Partial<Category>) =>
    api.patch<Category>(`/categories/${id}`, body),
  locations: (includeInactive = false) => api.get<Location[]>('/locations', { includeInactive }),
  createLocation: (body: { building: string; floor?: number | null; room: string; name: string }) =>
    api.post<Location>('/locations', body),
  updateLocation: (id: number, body: Partial<Location>) =>
    api.patch<Location>(`/locations/${id}`, body),
  assets: (filters: {
    page?: number;
    pageSize?: number;
    q?: string;
    categoryId?: number | string;
    locationId?: number | string;
    status?: string;
  }) => api.get<Page<Asset | AssetSummary>>('/assets', filters),
  asset: (id: number) => api.get<AssetDetail>(`/assets/${id}`),
  createAsset: (body: Record<string, unknown>) => api.post<AssetDetail>('/assets', body),
  updateAsset: (id: number, body: Record<string, unknown>) =>
    api.patch<AssetDetail>(`/assets/${id}`, body),
  slaPolicies: () => api.get<SlaPolicy[]>('/sla-policies'),
  updateSla: (priority: Priority, body: { responseMinutes: number; resolutionMinutes: number }) =>
    api.patch<SlaPolicy>(`/sla-policies/${priority}`, body),
};

export const usersApi = {
  list: (filters: {
    page?: number;
    pageSize?: number;
    q?: string;
    role?: string;
    status?: string;
  }) => api.get<Page<AdminUser>>('/users', filters),
  technicians: () => api.get<Technician[]>('/users/technicians'),
  setRole: (id: string, role: Role) => api.patch<AdminUser>(`/users/${id}/role`, { role }),
  setStatus: (id: string, isActive: boolean) =>
    api.patch<AdminUser>(`/users/${id}/status`, { isActive }),
  resetPassword: (id: string) =>
    api.post<{ temporaryPassword: string }>(`/users/${id}/reset-password`),
};

export const dashboardApi = {
  summary: (range: { from?: string; to?: string }) =>
    api.get<DashboardSummary>('/dashboard/summary', range),
  trend: (range: { from?: string; to?: string }) =>
    api.get<TrendPoint[]>('/dashboard/trend', range),
  technicians: (range: { from?: string; to?: string }) =>
    api.get<TechnicianStat[]>('/dashboard/technicians', range),
  topAssets: (range: { from?: string; to?: string }) =>
    api.get<TopAsset[]>('/dashboard/top-assets', range),
};

export type { HoldReason };
