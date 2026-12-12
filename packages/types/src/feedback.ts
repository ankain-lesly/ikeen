export const FEEDBACK_CATEGORIES = [
  'bug',
  'feature',
  'ux',
  'performance',
  'other',
] as const;

export type FeedbackCategory = (typeof FEEDBACK_CATEGORIES)[number];

export type FeedbackPlatform = 'web' | 'mobile' | 'desktop';

export type FeedbackStatus = 'open' | 'resolved';

export interface CreateFeedbackInput {
  rating: number;
  category?: string;
  tags?: string[];
  message?: string;
  contactEmail?: string;
  platform?: FeedbackPlatform;
  appVersion?: string;
  pagePath?: string;
}

export interface FeedbackUserSummary {
  id: string;
  email: string;
  firstName: string;
  lastName: string;
  username: string;
}

export interface FeedbackItem {
  id: string;
  userId: string | null;
  rating: number;
  category: string;
  tags: string[];
  message: string | null;
  contactEmail: string | null;
  platform: FeedbackPlatform;
  appVersion: string | null;
  pagePath: string | null;
  status: FeedbackStatus;
  createdAt: string;
  updatedAt: string;
  user?: FeedbackUserSummary | null;
}

export interface FeedbackAdminListResponse {
  items: FeedbackItem[];
  total: number;
}
