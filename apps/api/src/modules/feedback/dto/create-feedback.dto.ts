import { Transform } from 'class-transformer';
import {
  IsArray,
  IsEmail,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
} from 'class-validator';
import type { FeedbackPlatform } from '@repo/types/feedback';

const FEEDBACK_PLATFORMS: readonly FeedbackPlatform[] = [
  'web',
  'mobile',
  'desktop',
];

export class CreateFeedbackDto {
  @IsInt()
  @Min(1)
  @Max(5)
  rating!: number;

  @IsString()
  @MaxLength(50)
  @IsOptional()
  category?: string;

  @IsArray()
  @IsString({ each: true })
  @IsOptional()
  tags?: string[];

  @IsString()
  @MaxLength(2000)
  @IsOptional()
  message?: string;

  @Transform(({ value }) =>
    typeof value === 'string' && value.trim() === '' ? undefined : value,
  )
  @IsEmail()
  @MaxLength(255)
  @IsOptional()
  contactEmail?: string;

  @IsIn(FEEDBACK_PLATFORMS)
  @IsOptional()
  platform?: FeedbackPlatform;

  @IsString()
  @MaxLength(50)
  @IsOptional()
  appVersion?: string;

  @IsString()
  @MaxLength(255)
  @IsOptional()
  pagePath?: string;
}
