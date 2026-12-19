import { DataSource } from 'typeorm';
import {
  BusinessUnitCode,
  PERMISSIONS,
  PermissionCode,
  RoleCode,
  SHARED_CASH_POOL_CODE,
} from '../../common/constants/domain.constants';
import { PermissionEntity } from '../../modules/users/entities/permission.entity';
import { RoleEntity } from '../../modules/users/entities/role.entity';
import { BusinessUnitEntity } from '../../modules/business-units/entities/business-unit.entity';
import { OperatingPeriodEntity } from '../../modules/business-units/entities/operating-period.entity';
import { CashAccountEntity } from '../../modules/cash/entities/cash-account.entity';
import { MenuCategoryEntity } from '../../modules/menu/entities/menu-category.entity';
import {
  MenuAvailabilityPeriod,
  MenuItemEntity,
} from '../../modules/menu/entities/menu-item.entity';
import { MenuItemServingEntity } from '../../modules/menu/entities/menu-item-serving.entity';
import { UnitOfMeasureEntity } from '../../modules/products/entities/unit-of-measure.entity';
import { PaymentMethodEntity } from '../../modules/sales/entities/payment-method.entity';

const PERMISSION_CATALOG: Array<{ code: PermissionCode; description: string }> = [
  { code: PERMISSIONS.USERS_READ, description: 'View application users and staff assignments' },
  {
    code: PERMISSIONS.USERS_MANAGE,
    description: 'Create, edit, deactivate users and change roles',
  },
  { code: PERMISSIONS.STAFF_MANAGE, description: 'Manage family staff operational assignments' },
  { code: PERMISSIONS.BUSINESS_UNITS_READ, description: 'View business units and schedules' },
  { code: PERMISSIONS.BUSINESS_UNITS_MANAGE, description: 'Manage business units and schedules' },
  { code: PERMISSIONS.AUDIT_READ, description: 'View audit logs and change history' },
  {
    code: PERMISSIONS.SETTINGS_MANAGE,
    description: 'Manage system settings and deferred configurations',
  },
  {
    code: PERMISSIONS.KARINDERYA_READ,
    description: 'View Karinderya sales, menu, production, and stock',
  },
  { code: PERMISSIONS.KARINDERYA_WRITE, description: 'Record Karinderya operations' },
  {
    code: PERMISSIONS.SARI_SARI_READ,
    description: 'View Sari-Sari Store sales, products, and stock',
  },
  { code: PERMISSIONS.SARI_SARI_WRITE, description: 'Record Sari-Sari Store operations' },
  {
    code: PERMISSIONS.FINANCE_READ,
    description: 'View shared cash pool, expenses, bills, and closings',
  },
  {
    code: PERMISSIONS.FINANCE_WRITE,
    description: 'Record expenses, allocations, and cash closings',
  },
  {
    code: PERMISSIONS.REPORTS_READ,
    description: 'View business-specific and consolidated reports',
  },
];

const ROLE_DEFINITIONS: Array<{
  code: RoleCode;
  name: string;
  description: string;
  permissions: PermissionCode[];
}> = [
  {
    code: RoleCode.ADMIN,
    name: 'Administrator',
    description:
      'Full access, user management, settings, transactions, reports, and financial controls.',
    permissions: PERMISSION_CATALOG.map((p) => p.code),
  },
  {
    code: RoleCode.STAFF,
    name: 'Staff',
    description:
      'Operational access to assigned sales, purchases, production, and inventory functions.',
    permissions: [
      PERMISSIONS.BUSINESS_UNITS_READ,
      PERMISSIONS.KARINDERYA_READ,
      PERMISSIONS.KARINDERYA_WRITE,
      PERMISSIONS.SARI_SARI_READ,
      PERMISSIONS.SARI_SARI_WRITE,
      PERMISSIONS.REPORTS_READ,
    ],
  },
  {
    code: RoleCode.VIEWER,
    name: 'Viewer',
    description: 'Read-only access to permitted dashboards and reports.',
    permissions: [
      PERMISSIONS.BUSINESS_UNITS_READ,
      PERMISSIONS.KARINDERYA_READ,
      PERMISSIONS.SARI_SARI_READ,
      PERMISSIONS.FINANCE_READ,
      PERMISSIONS.REPORTS_READ,
    ],
  },
];

/**
 * Idempotent system seed for Phase 1 foundation records.
 * Safe to run in development and production: does NOT seed fake transactions,
 * invented prices, opening cash balances, or hardcoded production users.
 */
export async function seedSystemFoundation(dataSource: DataSource): Promise<void> {
  await dataSource.transaction(async (manager) => {
    const permissionRepo = manager.getRepository(PermissionEntity);
    const roleRepo = manager.getRepository(RoleEntity);
    const buRepo = manager.getRepository(BusinessUnitEntity);
    const periodRepo = manager.getRepository(OperatingPeriodEntity);
    const cashRepo = manager.getRepository(CashAccountEntity);

    // 1. Seed permissions
    const permByCode = new Map<string, PermissionEntity>();
    for (const def of PERMISSION_CATALOG) {
      let entity = await permissionRepo.findOne({ where: { code: def.code } });
      if (!entity) {
        entity = permissionRepo.create(def);
        entity = await permissionRepo.save(entity);
      } else if (entity.description !== def.description) {
        entity.description = def.description;
        entity = await permissionRepo.save(entity);
      }
      permByCode.set(def.code, entity);
    }

    // 2. Seed roles and role-permission mappings
    for (const roleDef of ROLE_DEFINITIONS) {
      let role = await roleRepo.findOne({
        where: { code: roleDef.code },
        relations: ['permissions'],
      });
      const permissions = roleDef.permissions
        .map((code) => permByCode.get(code))
        .filter((p): p is PermissionEntity => Boolean(p));

      if (!role) {
        role = roleRepo.create({
          code: roleDef.code,
          name: roleDef.name,
          description: roleDef.description,
          permissions,
        });
      } else {
        role.name = roleDef.name;
        role.description = roleDef.description;
        role.permissions = permissions;
      }
      await roleRepo.save(role);
    }

    // 3. Seed the two business units
    const businessUnitsSeed = [
      {
        code: BusinessUnitCode.KARINDERYA,
        name: 'Karinderya',
        description:
          'Breakfast and lunch food operations, food production, sales, and ingredient inventory.',
      },
      {
        code: BusinessUnitCode.SARI_SARI_STORE,
        name: 'Sari-Sari Store',
        description:
          'Retail and tingi-tingi product sales, purchases, and merchandise inventory. Operating hours not yet configured.',
      },
    ];

    const buByCode = new Map<string, BusinessUnitEntity>();
    for (const buDef of businessUnitsSeed) {
      let bu = await buRepo.findOne({ where: { code: buDef.code } });
      if (!bu) {
        bu = buRepo.create({ ...buDef, isActive: true });
        bu = await buRepo.save(bu);
      }
      buByCode.set(bu.code, bu);
    }

    // 4. Seed Karinderya operating periods (Sari-Sari Store hours intentionally unconfigured)
    const karinderya = buByCode.get(BusinessUnitCode.KARINDERYA)!;
    const karinderyaPeriods = [
      {
        code: 'BREAKFAST',
        name: 'Breakfast / Almusal',
        startTime: '05:00:00',
        endTime: '10:00:00',
        sortOrder: 1,
      },
      {
        code: 'LUNCH',
        name: 'Lunch / Tanghalian',
        startTime: '10:00:00',
        endTime: '14:00:00',
        sortOrder: 2,
      },
    ];

    for (const pDef of karinderyaPeriods) {
      const existing = await periodRepo.findOne({
        where: { businessUnitId: karinderya.id, code: pDef.code },
      });
      if (!existing) {
        await periodRepo.save(
          periodRepo.create({
            businessUnitId: karinderya.id,
            ...pDef,
            isActive: true,
          }),
        );
      }
    }

    // 5. Seed single shared physical cash pool (no invented opening balance)
    const existingCashAccount = await cashRepo.findOne({
      where: { code: SHARED_CASH_POOL_CODE },
    });
    if (!existingCashAccount) {
      await cashRepo.save(
        cashRepo.create({
          code: SHARED_CASH_POOL_CODE,
          name: 'Shared Family Cash Pool',
          isSharedPool: true,
          isActive: true,
          notes:
            'Single physical cash pool shared by Karinderya and Sari-Sari Store. Opening balance is configurable by an Administrator.',
        }),
      );
    }

    // 6. Seed base units of measure
    const unitRepo = manager.getRepository(UnitOfMeasureEntity);
    const unitsSeed = [
      { code: 'pc', name: 'Piece' },
      { code: 'sachet', name: 'Sachet' },
      { code: 'pack', name: 'Pack' },
      { code: 'box', name: 'Box' },
      { code: 'bottle', name: 'Bottle' },
      { code: 'can', name: 'Can' },
      { code: 'kg', name: 'Kilogram' },
      { code: 'g', name: 'Gram' },
      { code: 'L', name: 'Liter' },
      { code: 'mL', name: 'Milliliter' },
      { code: 'batch', name: 'Batch' },
    ];
    for (const uDef of unitsSeed) {
      const existing = await unitRepo.findOne({ where: { code: uDef.code } });
      if (!existing) {
        await unitRepo.save(unitRepo.create(uDef));
      }
    }

    // 7. Seed baseline CASH payment method (other payment methods are deferred/configurable)
    const paymentMethodRepo = manager.getRepository(PaymentMethodEntity);
    const existingCashMethod = await paymentMethodRepo.findOne({ where: { code: 'CASH' } });
    if (!existingCashMethod) {
      await paymentMethodRepo.save(
        paymentMethodRepo.create({
          code: 'CASH',
          name: 'Cash',
          isCashEquivalent: true,
          isActive: true,
        }),
      );
    }

    // 8. Seed confirmed Karinderya menu categories, items, and authoritative serving prices (Plan §5)
    const menuCategoryRepo = manager.getRepository(MenuCategoryEntity);
    const menuItemRepo = manager.getRepository(MenuItemEntity);
    const servingRepo = manager.getRepository(MenuItemServingEntity);

    const categoryDefs = [
      { name: 'Breakfast', sortOrder: 1 },
      { name: 'Gulay', sortOrder: 2 },
      { name: 'Meat Viands', sortOrder: 3 },
      { name: 'Drinks & Palamig', sortOrder: 4 },
      { name: 'Sides & Snacks', sortOrder: 5 },
    ];
    const catByName = new Map<string, MenuCategoryEntity>();
    for (const cDef of categoryDefs) {
      let cat = await menuCategoryRepo.findOne({
        where: { businessUnitId: karinderya.id, name: cDef.name },
      });
      if (!cat) {
        cat = await menuCategoryRepo.save(
          menuCategoryRepo.create({
            businessUnitId: karinderya.id,
            name: cDef.name,
            sortOrder: cDef.sortOrder,
            isActive: true,
          }),
        );
      }
      catByName.set(cat.name, cat);
    }

    const menuSeed: Array<{
      category: string;
      name: string;
      availabilityPeriod: MenuAvailabilityPeriod;
      servings: Array<{ servingName: string; currentPrice: string; sortOrder: number }>;
    }> = [
      // Breakfast (₱25 regular, ₱15 half)
      ...['Pancit bihon', 'Palabok', 'Sopas', 'Champorado'].map((name) => ({
        category: 'Breakfast',
        name,
        availabilityPeriod: MenuAvailabilityPeriod.BREAKFAST,
        servings: [
          { servingName: 'Regular / one order', currentPrice: '25.00', sortOrder: 1 },
          { servingName: 'Half order', currentPrice: '15.00', sortOrder: 2 },
        ],
      })),
      // Tanghalian — Gulay (₱50 regular, ₱30 half)
      {
        category: 'Gulay',
        name: 'Gulay',
        availabilityPeriod: MenuAvailabilityPeriod.LUNCH,
        servings: [
          { servingName: 'Regular / one order', currentPrice: '50.00', sortOrder: 1 },
          { servingName: 'Half order', currentPrice: '30.00', sortOrder: 2 },
        ],
      },
      // Tanghalian — Meat viands (₱70 one order ONLY; no half serving)
      ...['Pork viand', 'Chicken viand', 'Beef viand'].map((name) => ({
        category: 'Meat Viands',
        name,
        availabilityPeriod: MenuAvailabilityPeriod.LUNCH,
        servings: [{ servingName: 'One order', currentPrice: '70.00', sortOrder: 1 }],
      })),
      // Palamig (₱5 8 oz, ₱10 16 oz)
      {
        category: 'Drinks & Palamig',
        name: 'Palamig',
        availabilityPeriod: MenuAvailabilityPeriod.LUNCH,
        servings: [
          { servingName: '8 oz cup', currentPrice: '5.00', sortOrder: 1 },
          { servingName: '16 oz plastic with straw', currentPrice: '10.00', sortOrder: 2 },
        ],
      },
      // Lumpiang shanghai (₱10 per piece, selling period configurable)
      {
        category: 'Sides & Snacks',
        name: 'Lumpiang shanghai',
        availabilityPeriod: MenuAvailabilityPeriod.ALL_DAY,
        servings: [{ servingName: 'Per piece', currentPrice: '10.00', sortOrder: 1 }],
      },
    ];

    for (const itemDef of menuSeed) {
      const category = catByName.get(itemDef.category)!;
      let item = await menuItemRepo.findOne({
        where: { businessUnitId: karinderya.id, name: itemDef.name },
      });
      if (!item) {
        item = await menuItemRepo.save(
          menuItemRepo.create({
            businessUnitId: karinderya.id,
            categoryId: category.id,
            name: itemDef.name,
            availabilityPeriod: itemDef.availabilityPeriod,
            isActive: true,
          }),
        );
      }

      for (const sDef of itemDef.servings) {
        const existingServing = await servingRepo.findOne({
          where: { menuItemId: item.id, servingName: sDef.servingName },
        });
        if (!existingServing) {
          await servingRepo.save(
            servingRepo.create({
              menuItemId: item.id,
              servingName: sDef.servingName,
              currentPrice: sDef.currentPrice,
              sortOrder: sDef.sortOrder,
              isActive: true,
            }),
          );
        }
      }
    }
  });
}
