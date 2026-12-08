import { Global, Module } from '@nestjs/common';
import { InventoryController } from './inventory.controller';
import { InventoryService } from './inventory.service';
import { StockLedgerService } from './stock-ledger.service';

@Global()
@Module({
  controllers: [InventoryController],
  providers: [InventoryService, StockLedgerService],
  exports: [StockLedgerService],
})
export class InventoryModule {}
