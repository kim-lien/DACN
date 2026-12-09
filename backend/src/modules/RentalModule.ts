
import { Module } from '@nestjs/common';
import { RentalController } from '../controllers/RentalController';
import { DatabaseModule } from './DatabaseModule';
import {RentalSettlementService} from '../services/RentalSettlementService';

@Module({
  imports: [DatabaseModule],
  controllers: [RentalController],
  providers:[RentalSettlementService],
})
export class RentalModule {}
