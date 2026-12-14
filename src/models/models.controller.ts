import { Body, Controller, Post, Res } from '@nestjs/common';
import { ModelsService } from './models.service.js';
import type { Response } from 'express';

@Controller('models')
export class ModelsController {
  constructor(private readonly ModelsService: ModelsService) { }

  @Post('chat')
  baseChat(@Body() { meassage }: { meassage: string }) {
    return this.ModelsService.baseChat(meassage)
  }

  @Post('chatsystem')
  chatSystem(@Body() { system, meassage }: { system: string, meassage: string }) {
    return this.ModelsService.chatSystem(system, meassage)
  }

  @Post('chatstream')
  chatStream(@Body() { meassage }: { meassage: string }, @Res() res: Response) {
    return this.ModelsService.chatStream(meassage, res)
  }

  @Post('chatparser')
  chatWithParser(@Body() { meassage }: { meassage: string }) {
    return this.ModelsService.chatWithParser(meassage)
  }

}
