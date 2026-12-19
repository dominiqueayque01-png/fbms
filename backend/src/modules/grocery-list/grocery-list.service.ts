import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import Decimal from 'decimal.js';
import { Repository } from 'typeorm';
import { AuthenticatedUser } from '../../common/auth/authenticated-user.interface';
import { BusinessUnitCode, REALTIME_EVENTS } from '../../common/constants/domain.constants';
import { toMoneyString } from '../../common/decimal/money.util';
import { getManilaBusinessDate } from '../../common/time/manila-time.util';
import { AuditService } from '../audit/audit.service';
import { RealtimeGateway } from '../realtime/realtime.gateway';
import {
  CompleteGroceryTripDto,
  CreateGroceryListItemDto,
  UpdateGroceryListItemDto,
} from './dto/grocery-list.dto';
import {
  GroceryInvoiceItemSnapshot,
  GroceryListInvoiceEntity,
} from './entities/grocery-list-invoice.entity';
import { GroceryListItemEntity } from './entities/grocery-list-item.entity';

export interface GroceryListSummary {
  totalItems: number;
  boughtCount: number;
  remainingCount: number;
  totalBudget: string;
  boughtTotal: string;
  remainingBudget: string;
}

export interface GroceryListResponse {
  items: GroceryListItemEntity[];
  summary: GroceryListSummary;
}

@Injectable()
export class GroceryListService {
  constructor(
    @InjectRepository(GroceryListItemEntity)
    private readonly repo: Repository<GroceryListItemEntity>,
    @InjectRepository(GroceryListInvoiceEntity)
    private readonly invoiceRepo: Repository<GroceryListInvoiceEntity>,
    private readonly auditService: AuditService,
    private readonly realtimeGateway: RealtimeGateway,
  ) {}

  private notifyChanged(entityId?: string): void {
    this.realtimeGateway.emitBusinessUnitEvent(
      BusinessUnitCode.KARINDERYA,
      REALTIME_EVENTS.BUSINESS_UNIT_UPDATED,
      { entityType: 'GROCERY_LIST_ITEM', entityId },
    );
  }

  private buildSummary(items: GroceryListItemEntity[]): GroceryListSummary {
    let totalBudget = new Decimal(0);
    let boughtTotal = new Decimal(0);
    let boughtCount = 0;

    for (const item of items) {
      const amt = new Decimal(item.budgetAmount || '0');
      totalBudget = totalBudget.plus(amt);
      if (item.isBought) {
        boughtTotal = boughtTotal.plus(amt);
        boughtCount += 1;
      }
    }

    const remainingBudget = totalBudget.minus(boughtTotal);

    return {
      totalItems: items.length,
      boughtCount,
      remainingCount: items.length - boughtCount,
      totalBudget: totalBudget.toFixed(2),
      boughtTotal: boughtTotal.toFixed(2),
      remainingBudget: remainingBudget.toFixed(2),
    };
  }

  async list(): Promise<GroceryListResponse> {
    const items = await this.repo.find({
      order: { isBought: 'ASC', createdAt: 'DESC' },
    });
    return {
      items,
      summary: this.buildSummary(items),
    };
  }

  async create(
    dto: CreateGroceryListItemDto,
    actor: AuthenticatedUser,
  ): Promise<GroceryListItemEntity> {
    const created = await this.repo.save(
      this.repo.create({
        name: dto.name.trim(),
        budgetAmount: toMoneyString(dto.budgetAmount),
        isBought: false,
        isAlwaysInList: dto.isAlwaysInList ?? false,
        notes: dto.notes?.trim() || null,
        createdByUserId: actor.id,
      }),
    );

    await this.auditService.record({
      actorUserId: actor.id,
      action: 'GROCERY_ITEM_CREATED',
      entityType: 'GROCERY_LIST_ITEM',
      entityId: created.id,
      afterState: {
        name: created.name,
        budgetAmount: created.budgetAmount,
        isAlwaysInList: created.isAlwaysInList,
      },
    });

    this.notifyChanged(created.id);
    return created;
  }

  async update(
    id: string,
    dto: UpdateGroceryListItemDto,
    actor: AuthenticatedUser,
  ): Promise<GroceryListItemEntity> {
    const existing = await this.repo.findOneBy({ id });
    if (!existing) {
      throw new NotFoundException('Grocery list item not found.');
    }

    const before = {
      name: existing.name,
      budgetAmount: existing.budgetAmount,
      isBought: existing.isBought,
      isAlwaysInList: existing.isAlwaysInList,
      notes: existing.notes,
    };

    if (dto.name !== undefined) {
      existing.name = dto.name.trim();
    }
    if (dto.budgetAmount !== undefined) {
      existing.budgetAmount = toMoneyString(dto.budgetAmount);
    }
    if (dto.isBought !== undefined) {
      existing.isBought = dto.isBought;
    }
    if (dto.isAlwaysInList !== undefined) {
      existing.isAlwaysInList = dto.isAlwaysInList;
    }
    if (dto.notes !== undefined) {
      existing.notes = dto.notes ? dto.notes.trim() : null;
    }

    const saved = await this.repo.save(existing);

    await this.auditService.record({
      actorUserId: actor.id,
      action: 'GROCERY_ITEM_UPDATED',
      entityType: 'GROCERY_LIST_ITEM',
      entityId: saved.id,
      beforeState: before,
      afterState: {
        name: saved.name,
        budgetAmount: saved.budgetAmount,
        isBought: saved.isBought,
        isAlwaysInList: saved.isAlwaysInList,
        notes: saved.notes,
      },
    });

    this.notifyChanged(saved.id);
    return saved;
  }

  async remove(id: string, actor: AuthenticatedUser): Promise<{ deletedId: string }> {
    const existing = await this.repo.findOneBy({ id });
    if (!existing) {
      throw new NotFoundException('Grocery list item not found.');
    }

    await this.repo.delete({ id });

    await this.auditService.record({
      actorUserId: actor.id,
      action: 'GROCERY_ITEM_DELETED',
      entityType: 'GROCERY_LIST_ITEM',
      entityId: id,
      beforeState: {
        name: existing.name,
        budgetAmount: existing.budgetAmount,
      },
    });

    this.notifyChanged(id);
    return { deletedId: id };
  }

  async clearBought(actor: AuthenticatedUser): Promise<{ deletedCount: number }> {
    const result = await this.repo.delete({ isBought: true });
    const deletedCount = result.affected ?? 0;

    if (deletedCount > 0) {
      await this.auditService.record({
        actorUserId: actor.id,
        action: 'GROCERY_BOUGHT_CLEARED',
        entityType: 'GROCERY_LIST_ITEM',
        afterState: { deletedCount },
      });
      this.notifyChanged();
    }

    return { deletedCount };
  }

  async uncheckAll(actor: AuthenticatedUser): Promise<{ updatedCount: number }> {
    const result = await this.repo
      .createQueryBuilder()
      .update(GroceryListItemEntity)
      .set({ isBought: false })
      .where('is_bought = true')
      .execute();

    const updatedCount = result.affected ?? 0;

    if (updatedCount > 0) {
      await this.auditService.record({
        actorUserId: actor.id,
        action: 'GROCERY_LIST_UNCHECKED_ALL',
        entityType: 'GROCERY_LIST_ITEM',
        afterState: { updatedCount },
      });
      this.notifyChanged();
    }

    return { updatedCount };
  }

  /**
   * Called after making a PDF invoice or copying the Balintawak receipt:
   * - Saves an immutable invoice snapshot into grocery_list_invoices for today (Manila date)
   * - Removes all one-time items (isAlwaysInList = false)
   * - Keeps "Always in List" staples (e.g., Lumpia Wrapper, Gulaman, Intense Sugar, Pork Giniling)
   *   and unchecks them so they are ready for the next market trip.
   */
  async completeTrip(
    dto: CompleteGroceryTripDto,
    actor: AuthenticatedUser,
  ): Promise<{
    invoice: GroceryListInvoiceEntity;
    removedCount: number;
    keptAlwaysCount: number;
  }> {
    const currentItems = await this.repo.find({
      order: { isBought: 'ASC', createdAt: 'DESC' },
    });

    let ingredientsSubtotal = new Decimal(0);
    const snapshotItems: GroceryInvoiceItemSnapshot[] = currentItems.map((it) => {
      const amt = new Decimal(it.budgetAmount || '0');
      ingredientsSubtotal = ingredientsSubtotal.plus(amt);
      return {
        name: it.name,
        budgetAmount: amt.toFixed(2),
        notes: it.notes,
        isAlwaysInList: it.isAlwaysInList,
        isBought: it.isBought,
      };
    });

    const fareDec = new Decimal(dto.fareAmount ?? 0);
    const totalBudgetDec = ingredientsSubtotal.plus(fareDec);
    const invoiceDate = getManilaBusinessDate();

    const invoice = await this.invoiceRepo.save(
      this.invoiceRepo.create({
        invoiceDate,
        items: snapshotItems,
        itemCount: snapshotItems.length,
        ingredientsSubtotal: ingredientsSubtotal.toFixed(2),
        fareAmount: fareDec.toFixed(2),
        totalBudget: totalBudgetDec.toFixed(2),
        outputType: dto.outputType ?? 'PDF',
        preparedByName: actor.fullName || actor.username,
        createdByUserId: actor.id,
      }),
    );

    const deleteResult = await this.repo.delete({ isAlwaysInList: false });
    const removedCount = deleteResult.affected ?? 0;

    await this.repo
      .createQueryBuilder()
      .update(GroceryListItemEntity)
      .set({ isBought: false })
      .where('is_always_in_list = true')
      .execute();

    const keptAlwaysCount = await this.repo.count({ where: { isAlwaysInList: true } });

    await this.auditService.record({
      actorUserId: actor.id,
      action: 'GROCERY_TRIP_COMPLETED',
      entityType: 'GROCERY_LIST_INVOICE',
      entityId: invoice.id,
      afterState: {
        invoiceDate,
        itemCount: invoice.itemCount,
        totalBudget: invoice.totalBudget,
        outputType: invoice.outputType,
        removedCount,
        keptAlwaysCount,
      },
    });

    this.notifyChanged(invoice.id);
    return { invoice, removedCount, keptAlwaysCount };
  }

  async listHistory(date?: string): Promise<GroceryListInvoiceEntity[]> {
    const qb = this.invoiceRepo
      .createQueryBuilder('inv')
      .orderBy('inv.invoiceDate', 'DESC')
      .addOrderBy('inv.createdAt', 'DESC')
      .take(100);

    if (date && /^\d{4}-\d{2}-\d{2}$/.test(date)) {
      qb.where('inv.invoiceDate = :date', { date });
    }

    return qb.getMany();
  }

  async deleteHistoryInvoice(id: string, actor: AuthenticatedUser): Promise<{ deletedId: string }> {
    const existing = await this.invoiceRepo.findOneBy({ id });
    if (!existing) {
      throw new NotFoundException('Saved grocery invoice not found.');
    }

    await this.invoiceRepo.delete({ id });

    await this.auditService.record({
      actorUserId: actor.id,
      action: 'GROCERY_INVOICE_DELETED',
      entityType: 'GROCERY_LIST_INVOICE',
      entityId: id,
      beforeState: {
        invoiceDate: existing.invoiceDate,
        itemCount: existing.itemCount,
        totalBudget: existing.totalBudget,
      },
    });

    this.notifyChanged(id);
    return { deletedId: id };
  }
}
