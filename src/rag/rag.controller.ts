import { Body, Controller, Delete, Get, Post } from '@nestjs/common';
import { RagService } from './rag.service.js';

@Controller('rag')
export class RagController {
  constructor(private readonly RagService: RagService) { }

  @Post('load')
  loadDocuments(@Body() body: { documents: { id: string, content: string, source?: string }[] }) {
    return this.RagService.loadDocuments(body.documents)
  }
  // 纯向量查询 不调用大模型
  @Post('search')
  search(@Body() body: { query: string; topK?: number }) {
    return this.RagService.search(body.query, body.topK)
  }

  @Post('query')
  query(@Body() body: { question: string; topK?: number }) {
    return this.RagService.query(body.question, body.topK)
  }

  @Get('status')
  getStatus() {
    return this.RagService.getStatus()
  }

  @Delete('clear')
  clearKonwledage() {
    return this.RagService.clearKonwledage()
  }
}
