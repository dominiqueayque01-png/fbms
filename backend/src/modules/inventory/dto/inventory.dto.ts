import { ApiProperty } from '@nestjs/swagger';
import { IsEnum, IsNumber, IsString, IsUUID, MaxLength, MinLength } from 'class-validator';
import { InventoryMovementType } from '../../products/entities/inventory-movement.entity';

export class CreateInventoryAdjustmentDto {
  @ApiProperty()
  @IsUUID()
  inventoryItemId: string;

  @ApiProperty({
    enum: [
      InventoryMovementType.ADJUSTMENT,
      InventoryMovementType.SPOILAGE,
      InventoryMovementType.PRODUCTION_CONSUMPTION,
    ],
  })
  @IsEnum([
    InventoryMovementType.ADJUSTMENT,
    InventoryMovementType.SPOILAGE,
    InventoryMovementType.PRODUCTION_CONSUMPTION,
  ])
  movementType:
    | InventoryMovementType.ADJUSTMENT
    | InventoryMovementType.SPOILAGE
    | InventoryMovementType.PRODUCTION_CONSUMPTION;

  @ApiProperty({
    example: -2,
    description:
      'Signed quantity delta in base/selling units (negative for deduction, positive for addition)',
  })
  @IsNumber({ maxDecimalPlaces: 4 })
  quantityDeltaBase: number;

  @ApiProperty({ example: 'Physical stock count variance' })
  @IsString()
  @MinLength(3)
  @MaxLength(300)
  reason: string;
}
