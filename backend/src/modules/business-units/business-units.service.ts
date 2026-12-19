import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { AuthenticatedUser } from '../../common/auth/authenticated-user.interface';
import { RoleCode, SHARED_CASH_POOL_CODE } from '../../common/constants/domain.constants';
import { CashAccountEntity } from '../cash/entities/cash-account.entity';
import { BusinessUnitEntity } from './entities/business-unit.entity';
import { OperatingPeriodEntity } from './entities/operating-period.entity';

@Injectable()
export class BusinessUnitsService {
  constructor(
    @InjectRepository(BusinessUnitEntity)
    private readonly buRepo: Repository<BusinessUnitEntity>,
    @InjectRepository(OperatingPeriodEntity)
    private readonly periodRepo: Repository<OperatingPeriodEntity>,
    @InjectRepository(CashAccountEntity)
    private readonly cashRepo: Repository<CashAccountEntity>,
  ) {}

  async listAuthorizedBusinessUnits(user: AuthenticatedUser): Promise<BusinessUnitEntity[]> {
    const allUnits = await this.buRepo.find({
      relations: ['operatingPeriods'],
      order: { code: 'ASC' },
    });

    const isAdmin = user.roles.includes(RoleCode.ADMIN);
    const allowedIds = new Set(
      user.businessUnitAccess.filter((a) => a.canRead).map((a) => a.businessUnitId),
    );

    const filtered = isAdmin ? allUnits : allUnits.filter((bu) => allowedIds.has(bu.id));
    for (const bu of filtered) {
      bu.operatingPeriods = (bu.operatingPeriods ?? []).sort((a, b) => a.sortOrder - b.sortOrder);
    }
    return filtered;
  }

  async listOperatingPeriodsByCode(code: string): Promise<OperatingPeriodEntity[]> {
    const bu = await this.buRepo.findOne({ where: { code } });
    if (!bu) {
      return [];
    }
    return this.periodRepo.find({
      where: { businessUnitId: bu.id, isActive: true },
      order: { sortOrder: 'ASC' },
    });
  }

  async getSharedCashAccount(): Promise<CashAccountEntity | null> {
    return this.cashRepo.findOne({ where: { code: SHARED_CASH_POOL_CODE } });
  }
}
