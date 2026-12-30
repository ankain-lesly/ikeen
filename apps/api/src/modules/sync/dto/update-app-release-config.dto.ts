import { IsBoolean, IsOptional, IsString, ValidateIf } from 'class-validator';
import type { UpdateAppReleaseConfigInput } from '@repo/types/sync';

export class UpdateAppReleaseConfigDto implements UpdateAppReleaseConfigInput {
  @IsOptional()
  @ValidateIf((_, value) => value !== null)
  @IsString()
  activeVersion?: string | null;

  @IsOptional()
  @ValidateIf((_, value) => value !== null)
  @IsString()
  minRequiredVersion?: string | null;

  @IsOptional()
  @IsBoolean()
  mandatory?: boolean;
}
