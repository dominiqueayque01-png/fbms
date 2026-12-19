import { Controller, Get, ServiceUnavailableException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { DataSource } from 'typeorm';
import { APP_TIMEZONE } from '../../common/constants/domain.constants';
import { getManilaBusinessDate } from '../../common/time/manila-time.util';

@ApiTags('Health')
@Controller('health')
export class HealthController {
  constructor(
    private readonly dataSource: DataSource,
    private readonly configService: ConfigService,
  ) {}

  @Get('live')
  @ApiOperation({ summary: 'Liveness probe (no database call)' })
  getLive() {
    return {
      status: 'ok',
      service: 'fbms-backend',
      environment: this.configService.get<string>('APP_ENV', 'development'),
      timezone: APP_TIMEZONE,
      businessDate: getManilaBusinessDate(),
      timestamp: new Date().toISOString(),
    };
  }

  @Get('ready')
  @ApiOperation({ summary: 'Readiness probe (verifies PostgreSQL connectivity)' })
  async getReady() {
    try {
      await this.dataSource.query('SELECT 1');
      return {
        status: 'ready',
        database: 'connected',
        environment: this.configService.get<string>('APP_ENV', 'development'),
        timezone: APP_TIMEZONE,
        businessDate: getManilaBusinessDate(),
        timestamp: new Date().toISOString(),
      };
    } catch {
      throw new ServiceUnavailableException({
        status: 'not_ready',
        database: 'disconnected',
      });
    }
  }
}
