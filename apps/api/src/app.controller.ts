import { Controller, Get, Optional } from '@nestjs/common';
import { AppService } from './app.service.js';
import { EnvService } from './config/env.service.js';

@Controller()
export class AppController {
  constructor(
    private readonly appService: AppService,
    @Optional() private readonly envService?: EnvService,
  ) {}

  @Get()
  getHello(): string {
    return this.appService.getHello();
  }

  @Get('health')
  getHealth() {
    return {
      status: 'ok' as const,
      environment: this.envService?.NODE_ENV ?? 'development',
      timestamp: new Date().toISOString(),
    };
  }
}
