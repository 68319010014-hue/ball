// ชนิดข้อมูลที่ได้จาก backend (เขียนแยกจาก backend โดยตั้งใจ — Vercel build แต่ละโฟลเดอร์แยกกัน)
export type Role = 'user' | 'technician' | 'admin';
export type Status =
  'open' | 'assigned' | 'in_progress' | 'on_hold' | 'resolved' | 'closed' | 'cancelled';
export type Level = 'low' | 'medium' | 'high';
export type Priority = 'p1' | 'p2' | 'p3' | 'p4';
export type HoldReason = 'waiting_parts' | 'waiting_requester' | 'waiting_vendor';
export type TicketAction =
  | 'claim'
  | 'release'
  | 'assign'
  | 'start'
  | 'hold'
  | 'resume'
  | 'resolve'
  | 'close'
  | 'reopen'
  | 'cancel';
export type SlaStatus =
  'pending' | 'at_risk' | 'breached' | 'met' | 'missed' | 'paused' | 'not_applicable';

export interface User {
  id: string;
  email: string;
  fullName: string;
  phone: string | null;
  departmentId: number | null;
  departmentName: string | null;
  role: Role;
  mustChangePassword: boolean;
}

export interface AdminUser extends User {
  isActive: boolean;
  lastLoginAt: string | null;
  createdAt: string;
}

export interface Session {
  accessToken: string;
  expiresIn: number;
  user: User;
}

export interface Page<T> {
  data: T[];
  meta: { page: number; pageSize: number; total: number; totalPages: number };
}

export interface Department {
  id: number;
  name: string;
  isActive: boolean;
}
export interface Category {
  id: number;
  name: string;
  description: string | null;
  sortOrder: number;
  isActive: boolean;
}
export interface Location {
  id: number;
  building: string;
  floor: number | null;
  room: string;
  name: string;
  isActive: boolean;
}

export interface AssetSummary {
  id: number;
  assetTag: string;
  name: string;
  categoryId: number;
  categoryName: string;
  locationId: number | null;
  locationName: string | null;
}
export interface Asset extends AssetSummary {
  brand: string | null;
  model: string | null;
  serialNumber: string | null;
  status: 'active' | 'retired';
  purchasedAt: string | null;
  notes: string | null;
}
export interface AssetHistoryItem {
  id: string;
  ticketNo: string;
  title: string;
  status: Status;
  priority: Priority;
  createdAt: string;
  resolvedAt: string | null;
  resolutionNote: string | null;
}
export interface AssetDetail extends Asset {
  repairCount: number;
  history: AssetHistoryItem[];
}

export interface SlaPolicy {
  priority: Priority;
  responseMinutes: number;
  resolutionMinutes: number;
  updatedAt: string;
}

export interface Ticket {
  id: string;
  ticketNo: string;
  title: string;
  description: string;
  categoryId: number;
  categoryName: string;
  locationId: number;
  locationName: string;
  building: string;
  room: string;
  assetId: number | null;
  assetTag: string | null;
  assetName: string | null;
  impact: Level;
  urgency: Level;
  priority: Priority;
  status: Status;
  requesterId: string;
  requesterName: string;
  assigneeId: string | null;
  assigneeName: string | null;
  holdReason: HoldReason | null;
  resolutionNote: string | null;
  cancelReason: string | null;
  reopenCount: number;
  responseDueAt: string;
  resolutionDueAt: string;
  slaPausedAt: string | null;
  firstAssignedAt: string | null;
  resolvedAt: string | null;
  closedAt: string | null;
  cancelledAt: string | null;
  csatScore: number | null;
  csatComment: string | null;
  createdAt: string;
  updatedAt: string;
  sla: { response: SlaStatus; resolution: SlaStatus };
}
export interface TicketDetail extends Ticket {
  allowedActions: TicketAction[];
  permissions: {
    canEdit: boolean;
    canComment: boolean;
    canWriteInternalNote: boolean;
    canAttach: boolean;
    canChangePriority: boolean;
  };
}

export interface TicketEvent {
  id: number;
  eventType:
    | 'created'
    | 'updated'
    | 'status_changed'
    | 'assigned'
    | 'unassigned'
    | 'priority_changed'
    | 'attachment_added';
  fromValue: string | null;
  toValue: string | null;
  note: string | null;
  createdAt: string;
  actor: { id: string; fullName: string; role: Role } | null;
}
export interface TicketComment {
  id: string;
  body: string;
  visibility: 'public' | 'internal';
  createdAt: string;
  author: { id: string; fullName: string; role: Role };
}
export interface Attachment {
  id: string;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  createdAt: string;
  uploadedBy: string;
  url: string;
}

export interface Technician {
  id: string;
  fullName: string;
  email: string;
  activeTickets: number;
}

export interface DashboardSummary {
  totalTickets: number;
  byStatus: Array<{ status: Status; count: number }>;
  byCategory: Array<{ id: number; name: string; count: number }>;
  byPriority: Array<{ priority: Priority; count: number }>;
  overdueNow: number;
  slaCompliance: {
    responsePercent: number | null;
    resolutionPercent: number | null;
    responseSample: number;
    resolutionSample: number;
  };
  avgResolutionHours: number | null;
  csat: { average: number | null; responses: number };
}
export interface TrendPoint {
  date: string;
  created: number;
  resolved: number;
}
export interface TechnicianStat {
  id: string;
  fullName: string;
  activeTickets: number;
  resolvedInRange: number;
  overdue: number;
  avgResolutionHours: number | null;
  avgCsat: number | null;
}
export interface TopAsset {
  id: number;
  assetTag: string;
  name: string;
  locationName: string | null;
  repairCount: number;
  lastRepairAt: string;
}
