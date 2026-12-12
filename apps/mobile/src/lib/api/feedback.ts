import Constants from 'expo-constants';
import type { CreateFeedbackInput, FeedbackItem } from '@repo/types';

import { useAuthStore } from '@/lib/auth/auth-store';
import { apiClient } from './api-client';

export type SubmitFeedbackInput = Omit<
  CreateFeedbackInput,
  'platform' | 'appVersion'
>;

export async function submitFeedback(
  input: SubmitFeedbackInput,
): Promise<FeedbackItem> {
  const token = useAuthStore.getState().token;
  const trimmedMessage = input.message?.trim();
  const trimmedEmail = input.contactEmail?.trim();

  const payload: CreateFeedbackInput = {
    rating: input.rating,
    category: input.category || undefined,
    tags: input.tags && input.tags.length > 0 ? input.tags : undefined,
    message: trimmedMessage || undefined,
    contactEmail: trimmedEmail || undefined,
    pagePath: input.pagePath || undefined,
    platform: 'mobile',
    appVersion: Constants.expoConfig?.version ?? undefined,
  };

  return apiClient.post<FeedbackItem>('/feedback', payload, {
    token: token ?? undefined,
  });
}
