export enum BusinessUnitCode {
  KARINDERYA = 'KARINDERYA',
  SARI_SARI_STORE = 'SARI_SARI_STORE',
}

export enum AllocationScope {
  BUSINESS_UNIT = 'BUSINESS_UNIT',
  SHARED = 'SHARED',
}

export enum RoleCode {
  ADMIN = 'ADMIN',
  STAFF = 'STAFF',
  VIEWER = 'VIEWER',
}

export const PERMISSIONS = {
  USERS_READ: 'users:read',
  USERS_MANAGE: 'users:manage',
  STAFF_MANAGE: 'staff:manage',
  BUSINESS_UNITS_READ: 'business_units:read',
  BUSINESS_UNITS_MANAGE: 'business_units:manage',
  AUDIT_READ: 'audit:read',
  SETTINGS_MANAGE: 'settings:manage',
  KARINDERYA_READ: 'karinderya:read',
  KARINDERYA_WRITE: 'karinderya:write',
  SARI_SARI_READ: 'sari_sari:read',
  SARI_SARI_WRITE: 'sari_sari:write',
  FINANCE_READ: 'finance:read',
  FINANCE_WRITE: 'finance:write',
  REPORTS_READ: 'reports:read',
} as const;

export type PermissionCode = (typeof PERMISSIONS)[keyof typeof PERMISSIONS];

export const REALTIME_EVENTS = {
  CONNECTION_READY: 'connection.ready',
  SYNC_HEARTBEAT: 'sync.heartbeat',
  USER_UPDATED: 'user.updated',
  BUSINESS_UNIT_UPDATED: 'business_unit.updated',
  SALE_CREATED: 'sale.created',
  SALE_VOIDED: 'sale.voided',
  PAYMENT_RECORDED: 'payment.recorded',
  PURCHASE_CREATED: 'purchase.created',
  INVENTORY_UPDATED: 'inventory.updated',
  PRODUCTION_UPDATED: 'production.updated',
  EXPENSE_RECORDED: 'expense.recorded',
  CASH_CLOSING_COMPLETED: 'cash_closing.completed',
} as const;

export type RealtimeEventName = (typeof REALTIME_EVENTS)[keyof typeof REALTIME_EVENTS];

export const APP_TIMEZONE = 'Asia/Manila';
export const SHARED_CASH_POOL_CODE = 'SHARED_CASH_POOL';
