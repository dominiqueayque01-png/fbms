import { AuthenticatedUser } from '../../common/auth/authenticated-user.interface';
import { BusinessUnitCode, PERMISSIONS, RoleCode } from '../../common/constants/domain.constants';
import { resolveAuthorizedRealtimeRooms } from './realtime-rooms.util';

describe('resolveAuthorizedRealtimeRooms', () => {
  it('grants Admin all authorized business-unit, shared-finance, and admin rooms', () => {
    const admin: AuthenticatedUser = {
      id: 'user-admin',
      username: 'admin',
      fullName: 'Admin User',
      isActive: true,
      roles: [RoleCode.ADMIN],
      permissions: Object.values(PERMISSIONS),
      businessUnitAccess: [],
    };

    const rooms = resolveAuthorizedRealtimeRooms(admin);
    expect(rooms).toContain('role:ADMIN');
    expect(rooms).toContain('bu:KARINDERYA');
    expect(rooms).toContain('bu:SARI_SARI_STORE');
    expect(rooms).toContain('finance:SHARED');
  });

  it('scopes Staff strictly to their assigned business unit and excludes admin/finance rooms', () => {
    const sariStaff: AuthenticatedUser = {
      id: 'user-sister',
      username: 'sister',
      fullName: 'Sister',
      isActive: true,
      roles: [RoleCode.STAFF],
      permissions: [PERMISSIONS.SARI_SARI_READ, PERMISSIONS.SARI_SARI_WRITE],
      businessUnitAccess: [
        {
          businessUnitId: 'bu-sari',
          businessUnitCode: BusinessUnitCode.SARI_SARI_STORE,
          canRead: true,
          canWrite: true,
        },
      ],
    };

    const rooms = resolveAuthorizedRealtimeRooms(sariStaff);
    expect(rooms).toContain('bu:SARI_SARI_STORE');
    expect(rooms).not.toContain('bu:KARINDERYA');
    expect(rooms).not.toContain('finance:SHARED');
    expect(rooms).not.toContain('role:ADMIN');
  });

  it('returns no rooms for deactivated users', () => {
    const inactive: AuthenticatedUser = {
      id: 'user-inactive',
      username: 'former',
      fullName: 'Former User',
      isActive: false,
      roles: [RoleCode.ADMIN],
      permissions: Object.values(PERMISSIONS),
      businessUnitAccess: [],
    };
    expect(resolveAuthorizedRealtimeRooms(inactive)).toEqual([]);
  });
});
