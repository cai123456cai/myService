import { Module } from '@nestjs/common';
import { ChainsService } from './chains.service.js';
import { ChainsController } from './chains.controller.js';

@Module({
  providers: [ChainsService],
  controllers: [ChainsController]
})
export class ChainsModule {}
