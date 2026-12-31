import {
  CanActivate,
  ExecutionContext,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import type { Request } from 'express';
import { QStashService } from './qstash.service.js';

type RawBodyRequest = Request & { rawBody?: Buffer };

@Injectable()
export class QStashSignatureGuard implements CanActivate {
  constructor(private readonly qstash: QStashService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const req = context.switchToHttp().getRequest<RawBodyRequest>();
    const signature = req.header('upstash-signature') ?? '';
    const body = req.rawBody
      ? req.rawBody.toString('utf8')
      : typeof req.body === 'string'
        ? req.body
        : JSON.stringify(req.body ?? {});

    const valid = await this.qstash.verifySignature({ signature, body });
    if (!valid) {
      throw new UnauthorizedException('Invalid QStash signature');
    }
    return true;
  }
}
