import { ChatOllama } from '@langchain/ollama';
import { Injectable } from '@nestjs/common';
import { config } from '../config.js';
import { AIMessage, BaseMessage, HumanMessage, SystemMessage } from '@langchain/core/messages';
import type { Response } from 'express';

@Injectable()
export class MemoryService {
  private llm = new ChatOllama({
    model: config.ollama.chatModel,
    baseUrl: config.ollama.host,
    temperature: 0.1,   // 低温度，让工具调用决策更稳定
    think: false,
    numPredict: 1024,
  })

  // 会话存储：sessionId → 消息历史数组
  // NestJS Service 是单例，Map 在整个应用生命周期内存在
  private sessions = new Map<string, BaseMessage[]>()

  private systemMessage = new SystemMessage(
    '你是一个智能助手，能记住对话历史，根据上下文准确回答。',
  )

  private getOrCreate(sessionsId: string): BaseMessage[] {
    // 如果没有会话，创建一个并加入 SystemMessage
    if (!this.sessions.has(sessionsId)) {
      this.sessions.set(sessionsId, [this.systemMessage])
    }
    // 返回会话消息历史
    return this.sessions.get(sessionsId) || []
  }

  async chatMemory(sessionsId: string, message: string) {
    // 获取会话消息历史
    const history = this.getOrCreate(sessionsId)
    // console.log('@@@', history)
    // // 把用户新消息加入历史
    history.push(new HumanMessage(message))
    // 调用 LLM 生成回复
    const response = await this.llm.invoke(history)
    // 把模型回复也加入历史，下次对话继续携带
    history.push(response)
    // 返回回复
    return {
      sessionsId,
      message,
      reply: response.content,
      turns: Math.floor((history.length - 1) / 2) // 对话轮数
      // 1 是 SystemMessage，其他都是 HumanMessage 或 AIMessage
      // 所以轮数 = (消息数 - 1) / 2
    }
  }

  // ── 多轮对话（SSE 流式版本）──────────────────────────
  async chatStream(sessionId: string, message: string, res: Response) {
    res.setHeader('Content-Type', 'text/event-stream')
    res.setHeader('Cache-Control', 'no-cache')
    res.setHeader('Connection', 'keep-alive')
    res.setHeader('Access-Control-Allow-Origin', '*')

    const history = this.getOrCreate(sessionId)
    history.push(new HumanMessage(message))

    let fullReply = ''

    const stream = await this.llm.stream(history)
    for await (const chunk of stream) {
      if (chunk.content) {
        const text = String(chunk.content)
        fullReply += text
        res.write(`data: ${JSON.stringify({ text, sessionId })}\n\n`)
      }
    }

    // 流结束后把完整回复存入历史
    history.push(new AIMessage(fullReply))
    res.write(`data: ${JSON.stringify({ text: '[DONE]', turns: Math.floor((history.length - 1) / 2) })}\n\n`)
    res.end()
  }

  // ── 查看会话历史 ──────────────────────────────────────
  getHistory(sessionId: string) {
    const history = this.sessions.get(sessionId)
    if (!history) return { sessionId, exists: false, messages: [] }

    const messages = history
      .filter(m => !(m instanceof SystemMessage))
      .map((m, i) => ({
        index: i + 1,
        role: m instanceof HumanMessage ? 'user' : 'assistant',
        content: m.content,
      }))

    return {
      sessionId,
      exists: true,
      turns: Math.floor(messages.length / 2),
      messages,
    }
  }

  // ── 清空会话 ──────────────────────────────────────────
  clearSession(sessionId: string) {
    if (!this.sessions.has(sessionId)) {
      return { sessionId, cleared: false, message: '会话不存在' }
    }
    this.sessions.set(sessionId, [this.systemMessage])
    return { sessionId, cleared: true, message: '会话已清空' }
  }

  // ── 所有会话列表 ──────────────────────────────────────
  listSessions() {
    const sessions = Array.from(this.sessions.entries()).map(([id, h]) => ({
      sessionId: id,
      turns: Math.floor((h.length - 1) / 2),
    }))
    return { total: sessions.length, sessions }
  }
}
