import { AuthenticatedUser } from '../../common/auth/authenticated-user.interface';
import { BusinessUnitCode, PERMISSIONS, RoleCode } from '../../common/constants/domain.constants';

export const REALTIME_ROOMS = {
  user: (userId: string) => `user:${userId}`,
  role: (roleCode: string) => `role:${roleCode}`,
  businessUnit: (buCode: BusinessUnitCode | string) => `bu:${buCode}`,
  sharedFinance: 'finance:SHARED',
} as const;

/**
 * Computes the exact set of Socket.IO rooms a user is permitted to join.
 * Clients can NEVER self-subscribe to arbitrary rooms; this mirrors REST RBAC.
 */
export function resolveAuthorizedRealtimeRooms(user: AuthenticatedUser): string[] {
  if (!user.isActive) {
    return [];
  }

  const rooms = new Set<string>();
  rooms.add(REALTIME_ROOMS.user(user.id));

  const isAdmin = user.roles.includes(RoleCode.ADMIN);
  for (const role of user.roles) {
    rooms.add(REALTIME_ROOMS.role(role));
  }

  const canReadBu = (code: BusinessUnitCode): boolean => {
    if (isAdmin) {
      return true;
    }
    return user.businessUnitAccess.some((a) => a.businessUnitCode === code && a.canRead);
  };

  if (
    user.permissions.includes(PERMISSIONS.KARINDERYA_READ) &&
    canReadBu(BusinessUnitCode.KARINDERYA)
  ) {
    rooms.add(REALTIME_ROOMS.businessUnit(BusinessUnitCode.KARINDERYA));
  }

  if (
    user.permissions.includes(PERMISSIONS.SARI_SARI_READ) &&
    canReadBu(BusinessUnitCode.SARI_SARI_STORE)
  ) {
    rooms.add(REALTIME_ROOMS.businessUnit(BusinessUnitCode.SARI_SARI_STORE));
  }

  if (user.permissions.includes(PERMISSIONS.FINANCE_READ)) {
    rooms.add(REALTIME_ROOMS.sharedFinance);
  }

  return Array.from(rooms).sort();
}
