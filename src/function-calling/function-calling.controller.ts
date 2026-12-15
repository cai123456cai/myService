import { Body, Controller, Post } from '@nestjs/common';
import { FunctionCallingService } from './function-calling.service.js';

@Controller('function-calling')
export class FunctionCallingController {
  constructor(private readonly FunctionCallingService: FunctionCallingService) { }

  @Post('run')
  runFunctionCalling(@Body() body: { message: string }) {
    return this.FunctionCallingService.runFunctionCalling(body.message)
  }
}
