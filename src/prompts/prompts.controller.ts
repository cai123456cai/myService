import { Body, Controller, Post } from '@nestjs/common';
import { PromptsService } from './prompts.service.js'
import { text } from 'stream/consumers';

@Controller('prompts')
export class PromptsController {
  constructor(private readonly PromptsService: PromptsService) { }

  @Post('translate')
  translate(@Body() { text, targetLanguage }: { text: string, targetLanguage: string }) {
    return this.PromptsService.translate(text, targetLanguage)
  }

  @Post('summarize')
  summarize(@Body() body: { text: string; maxWords: number }) {
    return this.PromptsService.summarizeText(body.text, body.maxWords)
  }

  @Post('classify')
  classify(@Body() body: { text: string }) {
    return this.PromptsService.classifyText(body.text)
  }

  @Post('code-review')
  codeReview(@Body() body: { code: string; language: string }) {
    return this.PromptsService.codeReview(body.code, body.language)
  }

}
