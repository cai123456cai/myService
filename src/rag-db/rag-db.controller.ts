import { Body, Controller, Delete, Get, Post } from '@nestjs/common';
import { RagDbService } from './rag-db.service.js';

@Controller('rag-db')
export class RagDbController {
  constructor(private readonly RagDbService: RagDbService) { }

  @Post('load')
  loadDocuments(@Body() body: { documents: { id: string, content: string, source?: string }[] }) {
    return this.RagDbService.loadDocuments(body.documents)
  }
  // // 纯向量查询 不调用大模型
  @Post('search')
  search(@Body() body: { query: string; topK?: number }) {
    return this.RagDbService.search(body.query, body.topK)
  }

  // @Post('query')
  // query(@Body() body: { question: string; topK?: number }) {
  //   return this.RagDbService.query(body.question, body.topK)
  // }

  @Get('status')
  getStatus() {
    return this.RagDbService.getStatus()
  }

  // @Delete('clear')
  // clearKonwledage() {
  //   return this.RagDbService.clearKonwledage()
  // }
}
