import { BLOCK_TYPES, LIST_TYPES } from '@repo/types/notes';
import {
  IsIn,
  IsNumber,
  IsOptional,
  IsString,
  Min,
  ValidateIf,
} from 'class-validator';

export class UpsertBlockDto {
  @IsIn(BLOCK_TYPES)
  type: 'text' | 'list' | 'media';

  @IsNumber()
  @Min(0)
  @IsOptional()
  position?: number;

  /** Text: markdown string | List: ListItem[] | Media: MediaItem[] */
  @IsOptional()
  content?: unknown;

  @IsIn(LIST_TYPES)
  @IsOptional()
  listType?: 'checkbox' | 'bullet' | 'ordered';

  @ValidateIf((_, value) => value !== null)
  @IsString()
  @IsOptional()
  header?: string | null;

  @ValidateIf((_, value) => value !== null)
  @IsString()
  @IsOptional()
  footer?: string | null;
}
