import { Transform } from 'class-transformer';
import {
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
} from 'class-validator';
import type { FeedbackPlatform, FeedbackStatus } from '@repo/types/feedback';

const FEEDBACK_PLATFORMS: readonly FeedbackPlatform[] = [
  'web',
  'mobile',
  'desktop',
];

const FEEDBACK_STATUSES: readonly FeedbackStatus[] = ['open', 'resolved'];

export class ListFeedbackQueryDto {
  @IsIn(FEEDBACK_STATUSES)
  @IsOptional()
  status?: FeedbackStatus;

  @IsString()
  @MaxLength(50)
  @IsOptional()
  category?: string;

  @IsIn(FEEDBACK_PLATFORMS)
  @IsOptional()
  platform?: FeedbackPlatform;

  @Transform(({ value }) =>
    value === undefined || value === '' ? undefined : Number(value),
  )
  @IsInt()
  @Min(1)
  @Max(5)
  @IsOptional()
  rating?: number;

  @IsString()
  @IsOptional()
  search?: string;

  @Transform(({ value }) =>
    value === undefined || value === '' ? undefined : Number(value),
  )
  @IsInt()
  @Min(1)
  @Max(100)
  @IsOptional()
  limit?: number;

  @Transform(({ value }) =>
    value === undefined || value === '' ? undefined : Number(value),
  )
  @IsInt()
  @Min(0)
  @IsOptional()
  offset?: number;
}
