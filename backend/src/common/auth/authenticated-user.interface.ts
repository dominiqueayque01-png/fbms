export interface BusinessUnitAccessSummary {
  businessUnitId: string;
  businessUnitCode: string;
  canRead: boolean;
  canWrite: boolean;
}

export interface AuthenticatedUser {
  id: string;
  username: string;
  fullName: string;
  isActive: boolean;
  roles: string[];
  permissions: string[];
  businessUnitAccess: BusinessUnitAccessSummary[];
}
