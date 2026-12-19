import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { APP_GUARD } from '@nestjs/core';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import { TypeOrmModule } from '@nestjs/typeorm';
import { validateEnv } from './config/env.validation';
import { IdempotencyModule } from './common/idempotency/idempotency.module';
import { DATABASE_ENTITIES } from './database/entities';
import { AuditModule } from './modules/audit/audit.module';
import { AuthModule } from './modules/auth/auth.module';
import { BusinessUnitsModule } from './modules/business-units/business-units.module';
import { FinanceModule } from './modules/finance/finance.module';
import { GroceryListModule } from './modules/grocery-list/grocery-list.module';
import { HealthModule } from './modules/health/health.module';
import { InternalConsumptionModule } from './modules/internal-consumption/internal-consumption.module';
import { InventoryModule } from './modules/inventory/inventory.module';
import { MenuModule } from './modules/menu/menu.module';
import { ProductionModule } from './modules/production/production.module';
import { ProductsModule } from './modules/products/products.module';
import { PurchasesModule } from './modules/purchases/purchases.module';
import { RealtimeModule } from './modules/realtime/realtime.module';
import { ReportsModule } from './modules/reports/reports.module';
import { SalesModule } from './modules/sales/sales.module';
import { UsersModule } from './modules/users/users.module';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      envFilePath: ['.env', '.env.local'],
      validate: validateEnv,
    }),
    ThrottlerModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (configService: ConfigService) => [
        {
          ttl: configService.get<number>('THROTTLE_TTL_MS', 60000),
          limit: configService.get<number>('THROTTLE_LIMIT', 120),
        },
      ],
    }),
    TypeOrmModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (configService: ConfigService) => {
        const databaseUrl = configService.get<string>('DATABASE_URL');
        const useSsl = configService.get<boolean>('DB_SSL', false);
        const rejectUnauthorized = configService.get<boolean>('DB_SSL_REJECT_UNAUTHORIZED', true);

        const base = {
          type: 'postgres' as const,
          entities: DATABASE_ENTITIES,
          synchronize: false,
          migrationsRun: false,
          ssl: useSsl ? { rejectUnauthorized } : false,
        };

        if (databaseUrl) {
          return { ...base, url: databaseUrl };
        }

        return {
          ...base,
          host: configService.get<string>('DB_HOST', '127.0.0.1'),
          port: configService.get<number>('DB_PORT', 5432),
          username: configService.get<string>('DB_USERNAME', 'fbms_dev'),
          password: configService.get<string>('DB_PASSWORD', 'fbms_dev_local_only'),
          database: configService.get<string>('DB_NAME', 'fbms_dev'),
        };
      },
    }),
    HealthModule,
    IdempotencyModule,
    AuditModule,
    UsersModule,
    AuthModule,
    BusinessUnitsModule,
    RealtimeModule,
    MenuModule,
    ProductsModule,
    SalesModule,
    PurchasesModule,
    InventoryModule,
    ProductionModule,
    InternalConsumptionModule,
    FinanceModule,
    GroceryListModule,
    ReportsModule,
  ],
  providers: [
    {
      provide: APP_GUARD,
      useClass: ThrottlerGuard,
    },
  ],
})
export class AppModule {}
