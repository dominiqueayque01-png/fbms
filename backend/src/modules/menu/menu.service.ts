import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, Repository } from 'typeorm';
import { AuthenticatedUser } from '../../common/auth/authenticated-user.interface';
import { BusinessUnitCode, REALTIME_EVENTS } from '../../common/constants/domain.constants';
import { toMoneyString } from '../../common/decimal/money.util';
import { getManilaBusinessDate } from '../../common/time/manila-time.util';
import { AuditService } from '../audit/audit.service';
import { BusinessUnitEntity } from '../business-units/entities/business-unit.entity';
import { RealtimeGateway } from '../realtime/realtime.gateway';
import { CreateMenuItemDto, UpdateMenuItemDto, UpdateServingPriceDto } from './dto/menu.dto';
import { MenuCategoryEntity } from './entities/menu-category.entity';
import { MenuAvailabilityPeriod, MenuItemEntity } from './entities/menu-item.entity';
import { MenuItemServingEntity } from './entities/menu-item-serving.entity';
import { MenuServingPriceHistoryEntity } from './entities/menu-serving-price-history.entity';

@Injectable()
export class MenuService {
  constructor(
    private readonly dataSource: DataSource,
    @InjectRepository(BusinessUnitEntity)
    private readonly buRepo: Repository<BusinessUnitEntity>,
    @InjectRepository(MenuCategoryEntity)
    private readonly categoryRepo: Repository<MenuCategoryEntity>,
    @InjectRepository(MenuItemEntity)
    private readonly itemRepo: Repository<MenuItemEntity>,
    @InjectRepository(MenuItemServingEntity)
    private readonly servingRepo: Repository<MenuItemServingEntity>,
    private readonly auditService: AuditService,
    private readonly realtimeGateway: RealtimeGateway,
  ) {}

  private notifyKarinderyaMenuChanged(entityId?: string): void {
    this.realtimeGateway.emitBusinessUnitEvent(
      BusinessUnitCode.KARINDERYA,
      REALTIME_EVENTS.BUSINESS_UNIT_UPDATED,
      { entityType: 'MENU_ITEM', entityId },
    );
  }

  private async getKarinderyaUnit(): Promise<BusinessUnitEntity> {
    return this.buRepo.findOneByOrFail({ code: BusinessUnitCode.KARINDERYA });
  }

  async listCategories(): Promise<MenuCategoryEntity[]> {
    const karinderya = await this.getKarinderyaUnit();
    return this.categoryRepo.find({
      where: { businessUnitId: karinderya.id, isActive: true },
      order: { sortOrder: 'ASC', name: 'ASC' },
    });
  }

  private withTodayFlag(item: MenuItemEntity, todayDate: string) {
    return {
      ...item,
      isAvailableToday: item.isActive && (item.isEverydayItem || item.availableForDate === todayDate),
    };
  }

  async listItems(options?: {
    period?: MenuAvailabilityPeriod;
    includeInactive?: boolean;
    todayOnly?: boolean;
  }) {
    const karinderya = await this.getKarinderyaUnit();
    const todayDate = getManilaBusinessDate();

    const qb = this.itemRepo
      .createQueryBuilder('item')
      .leftJoinAndSelect('item.category', 'category')
      .leftJoinAndSelect('item.servings', 'serving')
      .where('item.businessUnitId = :buId', { buId: karinderya.id })
      .orderBy('category.sortOrder', 'ASC')
      .addOrderBy('item.name', 'ASC')
      .addOrderBy('serving.sortOrder', 'ASC');

    if (!options?.includeInactive) {
      qb.andWhere('item.isActive = true');
    }

    if (options?.todayOnly) {
      qb.andWhere('(item.isEverydayItem = true OR item.availableForDate = :todayDate)', {
        todayDate,
      });
    }

    if (options?.period && options.period !== MenuAvailabilityPeriod.ALL_DAY) {
      qb.andWhere('(item.availabilityPeriod = :period OR item.availabilityPeriod = :allDay)', {
        period: options.period,
        allDay: MenuAvailabilityPeriod.ALL_DAY,
      });
    }

    const items = await qb.getMany();
    return items.map((item) => this.withTodayFlag(item, todayDate));
  }

  async createItem(dto: CreateMenuItemDto, actor: AuthenticatedUser): Promise<MenuItemEntity> {
    const karinderya = await this.getKarinderyaUnit();
    const category = await this.categoryRepo.findOne({
      where: { id: dto.categoryId, businessUnitId: karinderya.id },
    });
    if (!category) {
      throw new BadRequestException('Selected menu category does not exist.');
    }

    const savedId = await this.dataSource.transaction(async (manager) => {
      const itemRepo = manager.getRepository(MenuItemEntity);
      const servingRepo = manager.getRepository(MenuItemServingEntity);
      const historyRepo = manager.getRepository(MenuServingPriceHistoryEntity);

      const todayDate = getManilaBusinessDate();
      const item = await itemRepo.save(
        itemRepo.create({
          businessUnitId: karinderya.id,
          categoryId: category.id,
          name: dto.name.trim(),
          availabilityPeriod: dto.availabilityPeriod,
          description: dto.description?.trim() ?? null,
          notes: dto.notes?.trim() ?? null,
          isActive: true,
          availableForDate: dto.availableToday === false ? null : todayDate,
          isEverydayItem: Boolean(dto.isEverydayItem),
          imageUrl: dto.imageUrl?.trim() || null,
        }),
      );

      for (let i = 0; i < dto.servings.length; i++) {
        const s = dto.servings[i];
        const priceStr = toMoneyString(s.price);
        const serving = await servingRepo.save(
          servingRepo.create({
            menuItemId: item.id,
            servingName: s.servingName.trim(),
            currentPrice: priceStr,
            sortOrder: s.sortOrder ?? i + 1,
            isActive: true,
          }),
        );
        await historyRepo.save(
          historyRepo.create({
            menuItemServingId: serving.id,
            price: priceStr,
            changedByUserId: actor.id,
            reason: 'Initial configured price',
          }),
        );
      }

      await this.auditService.record(
        {
          entityType: 'MENU_ITEM',
          entityId: item.id,
          action: 'MENU_ITEM_CREATED',
          actorUserId: actor.id,
          businessUnitId: karinderya.id,
          afterState: { name: item.name, availabilityPeriod: item.availabilityPeriod },
        },
        manager,
      );

      return item.id;
    });

    this.notifyKarinderyaMenuChanged(savedId);

    return this.itemRepo.findOneOrFail({
      where: { id: savedId },
      relations: ['category', 'servings'],
    });
  }

  async updateItem(
    id: string,
    dto: UpdateMenuItemDto,
    actor: AuthenticatedUser,
  ): Promise<MenuItemEntity> {
    const existing = await this.itemRepo.findOne({ where: { id } });
    if (!existing) {
      throw new NotFoundException('Menu item not found.');
    }

    const beforeState = {
      name: existing.name,
      availabilityPeriod: existing.availabilityPeriod,
      isActive: existing.isActive,
    };

    if (dto.categoryId !== undefined) existing.categoryId = dto.categoryId;
    if (dto.name !== undefined) existing.name = dto.name.trim();
    if (dto.availabilityPeriod !== undefined) existing.availabilityPeriod = dto.availabilityPeriod;
    if (dto.description !== undefined) existing.description = dto.description?.trim() ?? null;
    if (dto.notes !== undefined) existing.notes = dto.notes?.trim() ?? null;
    if (dto.isActive !== undefined) existing.isActive = dto.isActive;
    if (dto.availableToday !== undefined) {
      existing.availableForDate = dto.availableToday ? getManilaBusinessDate() : null;
    }
    if (dto.isEverydayItem !== undefined) {
      existing.isEverydayItem = dto.isEverydayItem;
    }
    if (dto.imageUrl !== undefined) {
      existing.imageUrl = dto.imageUrl ? dto.imageUrl.trim() : null;
    }

    await this.dataSource.transaction(async (manager) => {
      await manager.getRepository(MenuItemEntity).save(existing);
      await this.auditService.record(
        {
          entityType: 'MENU_ITEM',
          entityId: existing.id,
          action: 'MENU_ITEM_UPDATED',
          actorUserId: actor.id,
          businessUnitId: existing.businessUnitId,
          beforeState,
          afterState: {
            name: existing.name,
            availabilityPeriod: existing.availabilityPeriod,
            isActive: existing.isActive,
          },
        },
        manager,
      );
    });

    this.notifyKarinderyaMenuChanged(existing.id);

    return this.itemRepo.findOneOrFail({
      where: { id: existing.id },
      relations: ['category', 'servings'],
    });
  }

  async deleteItem(id: string, actor: AuthenticatedUser): Promise<{ deleted: true; id: string }> {
    const existing = await this.itemRepo.findOne({ where: { id } });
    if (!existing) {
      throw new NotFoundException('Menu item not found.');
    }

    await this.dataSource.transaction(async (manager) => {
      await manager.getRepository(MenuItemEntity).delete({ id: existing.id });
      await this.auditService.record(
        {
          entityType: 'MENU_ITEM',
          entityId: existing.id,
          action: 'MENU_ITEM_DELETED',
          actorUserId: actor.id,
          businessUnitId: existing.businessUnitId,
          beforeState: {
            name: existing.name,
            availabilityPeriod: existing.availabilityPeriod,
            isActive: existing.isActive,
          },
        },
        manager,
      );
    });

    this.notifyKarinderyaMenuChanged(existing.id);
    return { deleted: true, id: existing.id };
  }

  async setAllAvailability(
    isActive: boolean,
    actor: AuthenticatedUser,
  ): Promise<{ updatedCount: number; isActive: boolean }> {
    const karinderya = await this.getKarinderyaUnit();
    const nextDate = isActive ? getManilaBusinessDate() : null;

    const updatedCount = await this.dataSource.transaction(async (manager) => {
      const result = await manager
        .getRepository(MenuItemEntity)
        .update({ businessUnitId: karinderya.id }, { availableForDate: nextDate });

      await this.auditService.record(
        {
          entityType: 'MENU_ITEM',
          action: isActive ? 'MENU_ALL_ENABLED_TODAY' : 'MENU_ALL_CLEARED_FOR_DAY',
          actorUserId: actor.id,
          businessUnitId: karinderya.id,
          afterState: { availableForDate: nextDate, updatedCount: result.affected ?? 0 },
        },
        manager,
      );

      return result.affected ?? 0;
    });

    this.notifyKarinderyaMenuChanged();
    return { updatedCount, isActive };
  }

  async updateServingPrice(
    servingId: string,
    dto: UpdateServingPriceDto,
    actor: AuthenticatedUser,
  ): Promise<MenuItemServingEntity> {
    const serving = await this.servingRepo.findOne({
      where: { id: servingId },
      relations: ['menuItem'],
    });
    if (!serving) {
      throw new NotFoundException('Menu serving option not found.');
    }

    const oldPrice = serving.currentPrice;
    const newPrice = toMoneyString(dto.newPrice);

    await this.dataSource.transaction(async (manager) => {
      serving.currentPrice = newPrice;
      await manager.getRepository(MenuItemServingEntity).save(serving);
      await manager.getRepository(MenuServingPriceHistoryEntity).save(
        manager.getRepository(MenuServingPriceHistoryEntity).create({
          menuItemServingId: serving.id,
          price: newPrice,
          changedByUserId: actor.id,
          reason: dto.reason?.trim() ?? null,
        }),
      );
      await this.auditService.record(
        {
          entityType: 'MENU_ITEM_SERVING',
          entityId: serving.id,
          action: 'MENU_PRICE_UPDATED',
          actorUserId: actor.id,
          businessUnitId: serving.menuItem.businessUnitId,
          beforeState: { price: oldPrice },
          afterState: { price: newPrice },
          reason: dto.reason?.trim() ?? null,
        },
        manager,
      );
    });

    this.notifyKarinderyaMenuChanged(serving.menuItemId);
    return this.servingRepo.findOneOrFail({ where: { id: serving.id } });
  }
}
