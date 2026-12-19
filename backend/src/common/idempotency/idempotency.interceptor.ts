import {
  CallHandler,
  ConflictException,
  ExecutionContext,
  Injectable,
  NestInterceptor,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import * as crypto from 'crypto';
import { Request, Response } from 'express';
import { Observable, from, of } from 'rxjs';
import { mergeMap } from 'rxjs/operators';
import { MoreThan, Repository } from 'typeorm';
import { AuthenticatedUser } from '../auth/authenticated-user.interface';
import { IdempotencyKeyEntity } from './idempotency-key.entity';

const IDEMPOTENCY_TTL_MS = 24 * 60 * 60 * 1000; // 24 hours

function hashRequest(userId: string, endpoint: string, body: unknown): string {
  const payload = JSON.stringify({ userId, endpoint, body: body ?? null });
  return crypto.createHash('sha256').update(payload).digest('hex');
}

/**
 * Prevents duplicate financial transactions (sales, payments, purchases, expenses,
 * daily closings) when a mobile device retries after a network interruption or reconnect.
 * Activated when the client supplies an `Idempotency-Key` request header.
 */
@Injectable()
export class IdempotencyInterceptor implements NestInterceptor {
  constructor(
    @InjectRepository(IdempotencyKeyEntity)
    private readonly idempotencyRepo: Repository<IdempotencyKeyEntity>,
  ) {}

  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    const http = context.switchToHttp();
    const req = http.getRequest<Request & { user?: AuthenticatedUser }>();
    const res = http.getResponse<Response>();

    const rawKey = req.headers['idempotency-key'];
    const key = Array.isArray(rawKey) ? rawKey[0]?.trim() : rawKey?.trim();
    const user = req.user;

    if (!key || !user) {
      return next.handle();
    }

    const endpoint = `${req.method.toUpperCase()} ${req.baseUrl}${req.path}`;
    const requestHash = hashRequest(user.id, endpoint, req.body);

    return from(
      this.idempotencyRepo.findOne({
        where: {
          key,
          userId: user.id,
          expiresAt: MoreThan(new Date()),
        },
      }),
    ).pipe(
      mergeMap((existing) => {
        if (existing) {
          if (existing.requestHash !== requestHash) {
            throw new ConflictException(
              'Idempotency-Key was already used with a different request payload.',
            );
          }
          res.status(existing.responseStatus);
          res.setHeader('X-Idempotent-Replay', 'true');
          return of(existing.responseBody);
        }

        return next
          .handle()
          .pipe(
            mergeMap((responseBody) =>
              from(
                this.storeRecord(key, user.id, endpoint, requestHash, res.statusCode, responseBody),
              ).pipe(mergeMap(() => of(responseBody))),
            ),
          );
      }),
    );
  }

  private async storeRecord(
    key: string,
    userId: string,
    endpoint: string,
    requestHash: string,
    responseStatus: number,
    responseBody: unknown,
  ): Promise<void> {
    try {
      const sanitizedBody =
        responseBody && typeof responseBody === 'object'
          ? (JSON.parse(JSON.stringify(responseBody)) as Record<string, unknown>)
          : null;

      await this.idempotencyRepo.save(
        this.idempotencyRepo.create({
          key,
          userId,
          endpoint,
          requestHash,
          responseStatus,
          responseBody: sanitizedBody,
          expiresAt: new Date(Date.now() + IDEMPOTENCY_TTL_MS),
        }),
      );
    } catch {
      // If a parallel request raced on the unique key after commit, ignore persistence conflict
    }
  }
}
