import { Module } from '@nestjs/common';
import { PrismaService } from './prisma.service.js';

@Module({
  providers: [PrismaService],
  controllers: [],
  // 导出后，PostModule 等业务模块 import PrismaModule 才能注入 PrismaService
  exports: [PrismaService],
})
export class PrismaModule { }
