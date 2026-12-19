import { Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import {
  ConnectedSocket,
  MessageBody,
  OnGatewayConnection,
  OnGatewayDisconnect,
  OnGatewayInit,
  SubscribeMessage,
  WebSocketGateway,
  WebSocketServer,
} from '@nestjs/websockets';
import { Server, Socket } from 'socket.io';
import { AuthenticatedUser } from '../../common/auth/authenticated-user.interface';
import {
  BusinessUnitCode,
  REALTIME_EVENTS,
  RealtimeEventName,
  RoleCode,
} from '../../common/constants/domain.constants';
import { JwtPayload } from '../auth/jwt.strategy';
import { UsersService } from '../users/users.service';
import { REALTIME_ROOMS, resolveAuthorizedRealtimeRooms } from './realtime-rooms.util';

export interface MinimalRealtimePayload {
  event: RealtimeEventName;
  businessUnitCode?: BusinessUnitCode | 'SHARED';
  entityType?: string;
  entityId?: string;
  occurredAt: string;
}

interface AuthenticatedSocket extends Socket {
  data: {
    user?: AuthenticatedUser;
    rooms?: string[];
  };
}

@WebSocketGateway({
  namespace: '/realtime',
  cors: {
    origin: true,
    credentials: true,
  },
})
export class RealtimeGateway implements OnGatewayInit, OnGatewayConnection, OnGatewayDisconnect {
  private readonly logger = new Logger(RealtimeGateway.name);

  @WebSocketServer()
  server: Server;

  constructor(
    private readonly jwtService: JwtService,
    private readonly usersService: UsersService,
    private readonly configService: ConfigService,
  ) {}

  afterInit(server: Server): void {
    const allowedOrigins = this.configService.get<string[]>('CORS_ALLOWED_ORIGINS', [
      'http://localhost:5173',
    ]);

    // Enforce origin check and JWT authentication during Socket.IO middleware handshake
    server.use(async (socket: AuthenticatedSocket, next) => {
      try {
        const origin = socket.handshake.headers.origin;
        const nodeEnv = this.configService.get<string>('NODE_ENV', 'development');
        if (nodeEnv === 'production' && origin && !allowedOrigins.includes(origin)) {
          return next(new Error('Origin not allowed'));
        }

        const token = this.extractToken(socket);
        if (!token) {
          return next(new Error('Unauthorized: authentication token required'));
        }

        const payload = await this.jwtService.verifyAsync<JwtPayload>(token);
        const user = await this.usersService.getAuthenticatedUserById(payload.sub);
        if (!user || !user.isActive) {
          return next(new Error('Unauthorized: invalid or inactive user'));
        }

        socket.data.user = user;
        socket.data.rooms = resolveAuthorizedRealtimeRooms(user);
        return next();
      } catch {
        return next(new Error('Unauthorized: invalid authentication token'));
      }
    });
  }

  async handleConnection(client: AuthenticatedSocket): Promise<void> {
    const user = client.data.user;
    const rooms = client.data.rooms ?? [];
    if (!user) {
      client.disconnect(true);
      return;
    }

    for (const room of rooms) {
      await client.join(room);
    }

    this.logger.debug(`Socket connected: user=${user.username} rooms=[${rooms.join(', ')}]`);

    client.emit(REALTIME_EVENTS.CONNECTION_READY, {
      userId: user.id,
      username: user.username,
      rooms,
      serverTime: new Date().toISOString(),
    });
  }

  handleDisconnect(client: AuthenticatedSocket): void {
    const username = client.data.user?.username ?? 'unknown';
    this.logger.debug(`Socket disconnected: user=${username}`);
  }

  /**
   * Explicitly rejects client attempts to subscribe to unauthorized rooms.
   */
  @SubscribeMessage('room.subscribe')
  handleRoomSubscribeAttempt(
    @ConnectedSocket() client: AuthenticatedSocket,
    @MessageBody() payload: { room?: string },
  ) {
    const allowed = client.data.rooms ?? [];
    const requestedRoom = payload?.room ?? '';
    if (!allowed.includes(requestedRoom)) {
      return {
        ok: false,
        error: 'Forbidden: you are not authorized to subscribe to this channel.',
      };
    }
    return { ok: true, room: requestedRoom };
  }

  @SubscribeMessage('ping')
  handlePing(@ConnectedSocket() client: AuthenticatedSocket) {
    return {
      ok: true,
      userId: client.data.user?.id,
      serverTime: new Date().toISOString(),
    };
  }

  /**
   * Emits minimal business-unit event identifiers ONLY after DB commit.
   */
  emitBusinessUnitEvent(
    businessUnitCode: BusinessUnitCode,
    event: RealtimeEventName,
    details: { entityType?: string; entityId?: string },
  ): void {
    const payload: MinimalRealtimePayload = {
      event,
      businessUnitCode,
      entityType: details.entityType,
      entityId: details.entityId,
      occurredAt: new Date().toISOString(),
    };
    this.server.to(REALTIME_ROOMS.businessUnit(businessUnitCode)).emit(event, payload);
  }

  emitSharedFinanceEvent(
    event: RealtimeEventName,
    details: { entityType?: string; entityId?: string },
  ): void {
    const payload: MinimalRealtimePayload = {
      event,
      businessUnitCode: 'SHARED',
      entityType: details.entityType,
      entityId: details.entityId,
      occurredAt: new Date().toISOString(),
    };
    this.server.to(REALTIME_ROOMS.sharedFinance).emit(event, payload);
  }

  emitAdminEvent(
    event: RealtimeEventName,
    details: { entityType?: string; entityId?: string },
  ): void {
    const payload: MinimalRealtimePayload = {
      event,
      entityType: details.entityType,
      entityId: details.entityId,
      occurredAt: new Date().toISOString(),
    };
    this.server.to(REALTIME_ROOMS.role(RoleCode.ADMIN)).emit(event, payload);
  }

  private extractToken(socket: Socket): string | null {
    const authToken = socket.handshake.auth?.token;
    if (typeof authToken === 'string' && authToken.trim().length > 0) {
      return authToken.replace(/^Bearer\s+/i, '').trim();
    }
    const header = socket.handshake.headers.authorization;
    if (typeof header === 'string' && header.startsWith('Bearer ')) {
      return header.slice(7).trim();
    }
    return null;
  }
}
