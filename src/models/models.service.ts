import { Injectable } from '@nestjs/common';
import { ChatOllama } from '@langchain/ollama'
import type { Response } from 'express';
import { config } from '../config.js'
import { StringOutputParser } from '@langchain/core/output_parsers'
import { HumanMessage, SystemMessage } from '@langchain/core/messages';

@Injectable()
export class ModelsService {

  // 创建chatOllama实例
  private llm = new ChatOllama({
    model: config.ollama.chatModel,
    temperature: config.ollama.temperature,
    baseUrl: config.ollama.host,
    think: false,
    numPredict: 512 // 最大预测token数
  })

  async baseChat(meassage: string) {
    const response = await this.llm.invoke([
      new HumanMessage(meassage)
    ])

    return {
      question: meassage,
      answer: response.content,
      usage: response.usage_metadata, // token使用情况
    }
  }

  async chatSystem(system: string, meassage: string) {
    const response = await this.llm.invoke([
      new SystemMessage(system),
      new HumanMessage(meassage)
    ])
    return {
      system,
      question: meassage,
      answer: response.content,
      usage: response.usage_metadata, // token使用情况
    }
  }

  async chatStream(meassage: string, res: Response) {
    // 设置响应头，告诉客户端这是一个流式响应，而不是一个普通响应
    res.setHeader('Content-Type', 'text/event-stream')
    res.setHeader('Cache-Control', 'no-cache')
    // 开启长连接，避免客户端关闭连接
    res.setHeader('Connection', 'keep-alive')
    res.setHeader('Access-Control-Allow-Origin', '*') // 允许所有域名访问
    const stream = await this.llm.stream([
      new HumanMessage(meassage)
    ])
    let answer = ""
    for await (const chunk of stream) {
      answer += chunk.content // 累积生成回答
      res.write(`data: ${JSON.stringify(chunk)}\n\n`)
    }
    // 发送结束信号通知客户端回答完成
    res.write('data: {"type": "end"}\n\n')
    res.end()

  }

  // pipe 把多个组件串联成链，输出类型从 AIMessage 变成 string
  async chatWithParser(meassage: string) {
    // prompt → llm → parser 三步流水线
    // StringOutputParser 把 AIMessage.content 提取成纯字符串
    const chain = this.llm.pipe(new StringOutputParser())
    const answer = await chain.invoke([new HumanMessage(meassage)])
    // answer 直接是字符串，不是 AIMessage 对象
    return { question: meassage, answer }
  }
}
