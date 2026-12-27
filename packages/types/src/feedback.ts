export const FEEDBACK_CATEGORIES = [
  'bug',
  'feature',
  'ux',
  'sync',
  'agent',
  'reminders',
  'performance',
  'other',
] as const;

export type FeedbackCategory = (typeof FEEDBACK_CATEGORIES)[number];

export const FEEDBACK_CATEGORY_LABELS: Record<FeedbackCategory, string> = {
  bug: 'Bug',
  feature: 'Feature',
  ux: 'UI / UX',
  sync: 'Sync',
  agent: 'AI Agent',
  reminders: 'Reminders',
  performance: 'Performance',
  other: 'Other',
};

export const FEEDBACK_POSITIVE_TAGS = [
  'Fast & smooth',
  'Clean design',
  'Reliable sync',
  'Offline mode',
  'AI Agent',
  'Checklists & blocks',
  'Scratchpad',
  'Reminders',
  'Share sheet',
] as const;

export const FEEDBACK_CONSTRUCTIVE_TAGS = [
  'Bug or crash',
  'Sync issue',
  'Slow performance',
  'Confusing UI',
  'Missing feature',
  'Reminders issue',
  'Editor glitch',
  'Share sheet issue',
  'Search issue',
] as const;

export const FEEDBACK_PLATFORMS = ['web', 'mobile', 'desktop'] as const;
export type FeedbackPlatform = (typeof FEEDBACK_PLATFORMS)[number];

export const FEEDBACK_STATUSES = ['open', 'resolved'] as const;
export type FeedbackStatus = (typeof FEEDBACK_STATUSES)[number];

/**
 * Standardized 5-point sentiment emojis used consistently across Mobile, Web, and Desktop.
 * Ratings: 1 = Terrible, 2 = Poor, 3 = Okay, 4 = Good, 5 = Love it.
*/
export type SentimentOption = { rating: number; emoji: string; label: string };

export const FEEDBACK_SENTIMENT_EMOJIS: ReadonlyArray<SentimentOption> = [
  { rating: 1, emoji: '😠', label: 'Terrible' },
  { rating: 2, emoji: '😕', label: 'Poor' },
  { rating: 3, emoji: '😐', label: 'Okay' },
  { rating: 4, emoji: '🙂', label: 'Good' },
  { rating: 5, emoji: '🤩', label: 'Love it' },
];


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
