import { Module } from '@nestjs/common';
import {
  OperationsController,
  CatalogController,
} from '../controllers/OperationsController';
import { AssetService } from '../services/AssetService';
import { CareService } from '../services/CareService';
import { DeliveryService } from '../services/DeliveryService';
import { DeliveryTrackingService } from '../services/DeliveryTrackingService';
import { ExtensionService } from '../services/ExtensionService';
import { GeoService } from '../services/GeoService';
import { NotificationService } from '../services/NotificationService';
import { OverviewService } from '../services/OverviewService';

@Module({
  controllers: [OperationsController, CatalogController],
  providers: [
    AssetService,
    CareService,
    DeliveryService,
    DeliveryTrackingService,
    ExtensionService,
    GeoService,
    NotificationService,
    OverviewService,
  ],
})
export class OperationsModule {}