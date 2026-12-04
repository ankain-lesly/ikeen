import type { AuditSeverity } from './audit';

export type UserStatus =
  | 'active'
  | 'inactive'
  | 'pending'
  | 'deleted'
  | 'achieved';

export type UserRole = 'user' | 'admin';

export interface UserCounts {
  notes: number;
  folders: number;
  reminders: number;
  chatConversations: number;
  apiKeys: number;
  noteShares: number;
  pushTokens: number;
}

export interface UserSummary {
  id: string;
  firstName: string;
  lastName: string;
  username: string;
  email: string;
  type: UserRole;
  status: UserStatus;
  isEmailVerified: boolean;
  avatarUrl: string | null;
  lastLogin: string | null;
  createdAt: string;
  updatedAt: string;
  counts: UserCounts;
}

export interface UserActivityItem {
  id: string;
  action: string;
  severity: AuditSeverity;
  resourceType: string | null;
  resourceId: string | null;
  details: string | null;
  createdAt: string;
}

export interface UserDetail extends UserSummary {
  phone: string | null;
  isPhoneVerified: boolean;
  chatMemoriesCount: number;
  auditLogsCount: number;
  recentActivity: UserActivityItem[];
}

export interface UsersStats {
  totalUsers: number;
  activeUsers: number;
  newLast7Days: number;
  activeLast7Days: number;
  verifiedUsers: number;
  adminUsers: number;
}

export interface UsersFilters {
  page?: number;
  limit?: number;
  search?: string;
  type?: UserRole;
  status?: UserStatus;
}

export interface UsersListResponse {
  data: UserSummary[];
  stats: UsersStats;
  meta: {
    total: number;
    page: number;
    limit: number;
    totalPages: number;
  };
}
