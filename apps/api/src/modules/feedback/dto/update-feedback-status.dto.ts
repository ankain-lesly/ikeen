import { IsIn } from 'class-validator';
import type { FeedbackStatus } from '@repo/types/feedback';

const FEEDBACK_STATUSES: readonly FeedbackStatus[] = ['open', 'resolved'];

export class UpdateFeedbackStatusDto {
  @IsIn(FEEDBACK_STATUSES)
  status!: FeedbackStatus;
}
