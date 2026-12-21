export type BusinessUnitCode = 'KARINDERYA' | 'SARI_SARI_STORE';
export type RoleCode = 'ADMIN' | 'STAFF' | 'VIEWER';
export type ConnectionStatus = 'connected' | 'reconnecting' | 'offline';

export interface BusinessUnitAccess {
  businessUnitId: string;
  businessUnitCode: string;
  businessUnitName?: string;
  canRead: boolean;
  canWrite: boolean;
}

export interface AuthUser {
  id: string;
  username: string;
  fullName: string;
  isActive: boolean;
  roles: string[];
  permissions: string[];
  businessUnitAccess: BusinessUnitAccess[];
}

export interface OperatingPeriod {
  id: string;
  code: string;
  name: string;
  startTime: string;
  endTime: string;
  sortOrder: number;
  isActive: boolean;
}

export interface BusinessUnit {
  id: string;
  code: BusinessUnitCode;
  name: string;
  description: string | null;
  isActive: boolean;
  operatingPeriods: OperatingPeriod[];
}

export interface CashAccount {
  id: string;
  code: string;
  name: string;
  isSharedPool: boolean;
  isActive: boolean;
  notes: string | null;
}

export interface SafeUser {
  id: string;
  username: string;
  fullName: string;
  isActive: boolean;
  roles: Array<{ code: string; name: string }>;
  permissions: string[];
  businessUnitAccess: BusinessUnitAccess[];
  createdAt: string;
}

export interface StaffAssignment {
  id: string;
  userId: string | null;
  displayName: string;
  businessUnitId: string | null;
  businessUnit: BusinessUnit | null;
  responsibility: string;
  notes: string | null;
  isActive: boolean;
}

export interface AuditLog {
  id: string;
  entityType: string;
  entityId: string | null;
  action: string;
  actorUserId: string | null;
  businessUnitId: string | null;
  beforeState: Record<string, unknown> | null;
  afterState: Record<string, unknown> | null;
  reason: string | null;
  createdAt: string;
}

export type MenuAvailabilityPeriod = 'BREAKFAST' | 'LUNCH' | 'ALL_DAY';

export interface MenuCategory {
  id: string;
  name: string;
  sortOrder: number;
  isActive: boolean;
}

export interface MenuItemServing {
  id: string;
  menuItemId: string;
  servingName: string;
  currentPrice: string;
  sortOrder: number;
  isActive: boolean;
}

export interface MenuItem {
  id: string;
  name: string;
  availabilityPeriod: MenuAvailabilityPeriod;
  description: string | null;
  notes: string | null;
  isActive: boolean;
  availableForDate?: string | null;
  isAvailableToday?: boolean;
  isEverydayItem?: boolean;
  imageUrl?: string | null;
  category: MenuCategory;
  servings: MenuItemServing[];
}

export interface UnitOfMeasure {
  id: string;
  code: string;
  name: string;
}

export interface ProductWithStock {
  id: string;
  name: string;
  category: string | null;
  itemKind: 'MERCHANDISE' | 'INGREDIENT' | 'SUPPLY';
  baseUnit: UnitOfMeasure;
  purchaseUnit: UnitOfMeasure;
  conversionFactor: string;
  purchaseCost: string;
  sellingPrice: string;
  reorderLevel: string;
  expiryDate: string | null;
  isActive: boolean;
  currentStockBase: string;
  isLowStock: boolean;
}

export interface SaleItem {
  id: string;
  itemNameSnapshot: string;
  servingNameSnapshot: string | null;
  unitPriceSnapshot: string;
  quantity: string;
  lineTotal: string;
}

export interface PaymentRecord {
  id: string;
  amount: string;
  status: 'POSTED' | 'REVERSED';
  paidAt: string;
  notes: string | null;
}

export interface Sale {
  id: string;
  businessDate: string;
  customerReference: string | null;
  totalAmount: string;
  totalPaid: string;
  outstandingBalance: string;
  changeGiven?: string;
  paymentStatus: 'UNPAID' | 'PARTIALLY_PAID' | 'PAID';
  status: 'ACTIVE' | 'VOIDED';
  voidReason: string | null;
  soldAt: string;
  businessUnit: BusinessUnit;
  operatingPeriod: OperatingPeriod | null;
  items: SaleItem[];
  payments: PaymentRecord[];
}

export interface DailySalesSummary {
  id: string;
  businessDate: string;
  reconciliationMode: 'SUMMARY_ONLY_DAY' | 'ADDITIONAL_UNITEMIZED';
  totalSalesAmount: string;
  totalCollectionsAmount: string;
  status: 'ACTIVE' | 'VOIDED';
  notes: string | null;
  createdAt: string;
}

export interface SalesSummaryResponse {
  startDate: string;
  endDate: string;
  byBusinessUnit: Array<{
    businessUnitCode: string;
    itemizedSalesRevenue: string;
    dailySummarySalesRevenue: string;
    totalSalesRevenue: string;
    totalCollections: string;
    totalOutstandingBalance: string;
    saleCount: number;
    dailySummaryCount: number;
  }>;
  consolidated: {
    totalSalesRevenue: string;
    totalCollections: string;
    totalOutstandingBalance: string;
  };
}

export interface PurchaseItem {
  id: string;
  purchaseQuantity: string;
  conversionFactorApplied: string;
  baseQuantityAdded: string;
  unitCost: string;
  lineTotal: string;
  inventoryItem: { id: string; name: string };
  purchaseUnit: UnitOfMeasure;
}

export interface Purchase {
  id: string;
  allocationScope: 'BUSINESS_UNIT' | 'SHARED';
  purchaseDate: string;
  supplierName: string | null;
  totalAmount: string;
  amountPaid: string;
  paymentStatus: 'UNPAID' | 'PARTIALLY_PAID' | 'PAID';
  receiptReference: string | null;
  notes: string | null;
  status: 'ACTIVE' | 'VOIDED';
  businessUnit: BusinessUnit | null;
  items: PurchaseItem[];
  createdAt: string;
}

export interface InventoryMovement {
  id: string;
  movementType: string;
  quantityDeltaBase: string;
  unitCostBasis: string | null;
  sourceType: string | null;
  notes: string | null;
  occurredAt: string;
  inventoryItem: { id: string; name: string; baseUnit: UnitOfMeasure };
  businessUnit: BusinessUnit;
}

export interface ProductionBatch {
  id: string;
  productLabel: string;
  businessDate: string;
  quantityProduced: string;
  soldQuantity: string;
  familyConsumptionQuantity: string;
  spoiledQuantity: string;
  otherDeductionQuantity: string;
  remainingQuantity: string;
  notes: string | null;
  unit: UnitOfMeasure;
  producedAt: string;
}

export interface InternalConsumption {
  id: string;
  destinationPurpose:
    'KARINDERYA_COOKING' | 'KARINDERYA_CLEANING' | 'HOUSEHOLD_WITHDRAWAL' | 'OTHER_INTERNAL';
  accountingClassification: 'INGREDIENT_COST' | 'OPERATING_EXPENSE' | 'OWNER_WITHDRAWAL' | 'OTHER';
  quantityBase: string;
  unitCostBasis: string;
  totalCost: string;
  consumptionDate: string;
  notes: string | null;
  sourceBusinessUnit: BusinessUnit;
  destinationBusinessUnit: BusinessUnit | null;
  inventoryItem: { id: string; name: string; baseUnit: UnitOfMeasure };
}

export interface Expense {
  id: string;
  allocationScope: 'BUSINESS_UNIT' | 'SHARED';
  expenseDate: string;
  category: string;
  description: string;
  amount: string;
  paymentStatus: 'PAID' | 'UNPAID';
  businessUnit: BusinessUnit | null;
}

export interface Bill {
  id: string;
  allocationScope: 'BUSINESS_UNIT' | 'SHARED';
  billName: string;
  amount: string;
  dueDate: string | null;
  paymentDate: string | null;
  status: 'UNPAID' | 'PAID';
  notes: string | null;
  businessUnit: BusinessUnit | null;
}

export interface CashTransaction {
  id: string;
  allocationScope: 'BUSINESS_UNIT' | 'SHARED';
  direction: 'IN' | 'OUT';
  category: string;
  amount: string;
  notes: string | null;
  occurredAt: string;
  businessUnit: BusinessUnit | null;
}

export interface SharedCashSummary {
  physicalCashBalance: string;
  earmarkedInPool: {
    savings: string;
    grocery: string;
    bills: string;
    total: string;
  };
  unallocatedWorkingCash: string;
  latestClosingDate: string | null;
  carriedForwardOpeningCapital: string;
  recentTransactions: CashTransaction[];
}

export interface DailyCashClosing {
  id: string;
  closingDate: string;
  openingWorkingCapital: string;
  expectedCashBalance: string;
  countedCashBalance: string;
  discrepancyAmount: string;
  discrepancyExplanation: string | null;
  savingsAllocated: string;
  groceryAllocated: string;
  billsAllocated: string;
  closingWorkingCapital: string;
}

export interface GroceryListItem {
  id: string;
  name: string;
  budgetAmount: string;
  isBought: boolean;
  isAlwaysInList?: boolean;
  notes: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface GroceryListSummary {
  totalItems: number;
  boughtCount: number;
  remainingCount: number;
  totalBudget: string;
  boughtTotal: string;
  remainingBudget: string;
}

export interface GroceryListResponse {
  items: GroceryListItem[];
  summary: GroceryListSummary;
}

export interface GroceryInvoiceItemSnapshot {
  name: string;
  budgetAmount: string;
  notes: string | null;
  isAlwaysInList: boolean;
  isBought: boolean;
}

export interface GroceryListInvoice {
  id: string;
  invoiceDate: string;
  items: GroceryInvoiceItemSnapshot[];
  itemCount: number;
  ingredientsSubtotal: string;
  fareAmount: string;
  totalBudget: string;
  outputType: 'PDF' | 'COPY_TEXT';
  preparedByName: string | null;
  createdAt: string;
}
