import {
  Controller,
  Post,
  Get,
  Query,
  UseGuards,
  UseInterceptors,
  UploadedFile,
  Body,
  Req,
  BadRequestException,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard.js';
import { MediaService } from './media.service.js';
import { type AuthenticatedRequest } from '../auth/jwt.strategy.js';

import {
  LIBRARY_MEDIA_KINDS,
  MEDIA_FOLDER_FILTERS,
  type LibraryMediaKind,
  type MediaFolderFilter,
} from '@repo/types';

export interface MulterFile {
  fieldname: string;
  originalname: string;
  encoding: string;
  mimetype: string;
  size: number;
  buffer: Buffer;
}

const VALID_FOLDERS = new Set<MediaFolderFilter>(MEDIA_FOLDER_FILTERS);
const VALID_TYPES = new Set<LibraryMediaKind>(LIBRARY_MEDIA_KINDS);

@Controller('media')
@UseGuards(JwtAuthGuard)
export class MediaController {
  constructor(private readonly mediaService: MediaService) {}

  @Post('upload')
  @UseInterceptors(
    FileInterceptor('file', {
      limits: { fileSize: 10 * 1024 * 1024 },
    }),
  )
  async upload(
    @UploadedFile() file: MulterFile | undefined,
    @Req() req: AuthenticatedRequest,
    @Body('folder') folder?: string,
  ) {
    if (!file?.buffer) {
      throw new BadRequestException('No file provided for upload');
    }

    const cleanFolder = folder?.trim().replace(/^\/+|\/+$/g, '');
    const userPrefix = `ikeen/${req.user.id}/`;
    const scopedFolder = cleanFolder
      ? cleanFolder.startsWith(userPrefix)
        ? cleanFolder
        : `${userPrefix}${cleanFolder}`
      : `${userPrefix}notes`;

    const uploaded = await this.mediaService.uploadBuffer(
      file.buffer,
      file.originalname,
      file.mimetype,
      scopedFolder,
      req.user.id,
    );

    return {
      ok: true,
      data: {
        id: uploaded.id,
        url: uploaded.url,
        filename: uploaded.filename,
        original_filename: uploaded.originalFilename ?? uploaded.filename,
        mime_type: uploaded.mimeType,
        size: uploaded.size,
      },
    };
  }

  @Get('user')
  async getUserMedia(
    @Req() req: AuthenticatedRequest,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
    @Query('folder') folder?: string,
    @Query('type') type?: string,
    @Query('tags') tags?: string,
  ) {
    const pageNum = page ? Math.max(1, parseInt(page, 10) || 1) : 1;
    const limitNum = limit ? Math.min(100, Math.max(1, parseInt(limit, 10) || 30)) : undefined;
    const folderFilter =
      folder && VALID_FOLDERS.has(folder as MediaFolderFilter)
        ? (folder as MediaFolderFilter)
        : undefined;
    const typeFilter =
      type && VALID_TYPES.has(type as LibraryMediaKind)
        ? (type as LibraryMediaKind)
        : undefined;
    const tagList = tags
      ? tags
          .split(',')
          .map((t) => t.trim())
          .filter(Boolean)
      : undefined;

    return this.mediaService.getUserMedia(req.user.id, {
      page: pageNum,
      limit: limitNum,
      folder: folderFilter,
      type: typeFilter,
      tags: tagList && tagList.length > 0 ? tagList : undefined,
    });
  }

  @Get('user/summary')
  async getUserMediaSummary(
    @Req() req: AuthenticatedRequest,
    @Query('folder') folder?: string,
    @Query('tags') tags?: string,
  ) {
    const folderFilter =
      folder && VALID_FOLDERS.has(folder as MediaFolderFilter)
        ? (folder as MediaFolderFilter)
        : undefined;
    const tagList = tags
      ? tags
          .split(',')
          .map((t) => t.trim())
          .filter(Boolean)
      : undefined;

    return this.mediaService.getUserMediaSummary(req.user.id, {
      folder: folderFilter,
      tags: tagList && tagList.length > 0 ? tagList : undefined,
    });
  }
}
