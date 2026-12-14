import { Body, Controller, Delete, Get, Param, Post, Res } from '@nestjs/common';
import { MemoryService } from './memory.service.js';
import type { Response } from 'express';

@Controller('memory')
export class MemoryController {
  constructor(private readonly memoryService: MemoryService) { }

  @Post('chat')
  chatMemory(@Body() body: { sessionsId: string, message: string }) {
    return this.memoryService.chatMemory(body.sessionsId, body.message)
  }

  @Get('history/:sessionId')
  getHistory(@Param('sessionId') sessionId: string) {
    return this.memoryService.getHistory(sessionId)
  }

  @Delete('session/:sessionId')
  clearSession(@Param('sessionId') sessionId: string) {
    return this.memoryService.clearSession(sessionId)
  }

  @Get('sessions')
  listSessions() {
    return this.memoryService.listSessions()
  }

  @Post('chatstream')
  chatStream(@Body() body: { sessionId: string; message: string }, @Res() res: Response) {
    return this.memoryService.chatStream(body.sessionId, body.message, res)
  }
}
