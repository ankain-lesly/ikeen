import { IsIn } from 'class-validator';
import { FEEDBACK_STATUSES, type FeedbackStatus } from '@repo/types/feedback';

export class UpdateFeedbackStatusDto {
  @IsIn(FEEDBACK_STATUSES)
  status!: FeedbackStatus;
}
