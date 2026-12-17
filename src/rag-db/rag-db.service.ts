import { ChatOllama, OllamaEmbeddings } from '@langchain/ollama';
import { Injectable } from '@nestjs/common';
import { DistanceStrategy, PGVectorStore } from '@langchain/community/vectorstores/pgvector';
import { config } from '../config.js';
import { Document } from '@langchain/core/documents';
import { Pool } from 'pg';
import { RecursiveCharacterTextSplitter } from '@langchain/textsplitters';
import { ChatPromptTemplate } from '@langchain/core/prompts';
import { StringOutputParser } from '@langchain/core/output_parsers';

@Injectable()
export class RagDbService {
  // 对话模型：RAG 场景用低温度，让回答更严格
  private llm = new ChatOllama({
    model: config.ollama.chatModel,
    baseUrl: config.ollama.host,
    temperature: 0.1,
  })

  // 向量化模型：把文本转成数字向量（用于相似度比较）
  private embeddings = new OllamaEmbeddings({
    model: config.ollama.embedModel,   // 'mxbai-embed-large'
    baseUrl: config.ollama.host,
  })

  // 内存向量库（null 表示未初始化）
  // private vectorStore: MemoryVectorStore | null = null
  private docCount = 0

  // 创建pgVector 连接池
  private pgPool = new Pool({
    connectionString: process.env.DATABASE_URL,
    max: 10, // 设置连接池最大连接数
    idleTimeoutMillis: 30000, // 设置空闲超时时间
    connectionTimeoutMillis: 30000, // 设置连接超时时间
  })

  // pgVector 配置
  private pgVectorStoreConfig = {
    pool: this.pgPool,
    collectionName: 'rag-knowledage-base',
    collectionTableName: 'langchain_pg_collection',
    tableName: 'langchain_pg_embedding',
    columns: {
      idColumnName: 'id',
      vectorColumnName: 'embedding',
      contentColumnName: 'content',
      metadataColumnName: 'metadata'
    },
    distanceStrategy: 'cosine' as DistanceStrategy,
    // 跳过表结构初始化
    skipInitializationCheck: true,
  }

  private vectorStore: PGVectorStore | null = null
  private vectorStorePromise: Promise<PGVectorStore> | null = null

  async getVectorStore(): Promise<PGVectorStore> {
    if (this.vectorStore) {
      return this.vectorStore
    }

    if (!this.vectorStorePromise) {
      this.vectorStorePromise = PGVectorStore.initialize(
        this.embeddings,
        this.pgVectorStoreConfig
      )
    }

    try {
      this.vectorStore = await this.vectorStorePromise
      return this.vectorStore
    } catch (error) {
      this.vectorStorePromise = null
      throw error
    }
  }

  async loadDocuments(documents: { id: string, content: string, source?: string }[]) {
    // 文本分块器
    const splitter = new RecursiveCharacterTextSplitter({
      chunkSize: 500,
      chunkOverlap: 50,
      separators: ['\n\n', '\n', '。', '！', '？', ' ', ''],
    })
    // 存储所有分块后的文档块
    const allDocs: Document[] = []


    for (const doc of documents) {
      // 分块文档内容，每个块包含 source 和 docId 信息，用于后续检索
      const chunks = await splitter.createDocuments(
        [doc.content], // 文档内容
        [{ source: doc.source || doc.id, docId: doc.id }], // 元数据
      )
      allDocs.push(...chunks)
    }
    // console.log(allDocs)
    // fromDocuments：批量向量化所有文档块，存入内存向量库
    // 内部调用 this.embeddings.embedDocuments(texts) 转成向量
    /**
     * @param allDocs 文档块数组，每个块包含文档内容和元数据
     * @param embeddings 向量化模型，用于将文本转成数字向量
     * 作用：将所有文档块的文本内容向量化，存入内存向量库
     * @returns 向量库实例
     */
    // this.vectorStore = await MemoryVectorStore.fromDocuments(
    //   allDocs, // 文档块
    //   this.embeddings, // 向量化模型
    // )
    // this.docCount = documents.length

    await PGVectorStore.fromDocuments(
      allDocs,
      this.embeddings,
      this.pgVectorStoreConfig
    )
    this.docCount += documents.length


    return {
      success: true,
      originalDocs: documents.length,
      totalChunks: allDocs.length,
      message: `加载 ${documents.length} 篇文档，共 ${allDocs.length} 个块`,
    }
  }

  // ── 纯向量检索（不过大模型，直接看检索结果）──────────
  async search(query: string, topK = 3) {

    const vectorStore = await this.getVectorStore()
    const results = await vectorStore.similaritySearchWithScore(query, topK);
    // await vectorStore.end(); // 使用完毕后关闭连接
    return {
      query,
      results: results.map(([doc, score]) => ({
        content: doc.pageContent,
        source: doc.metadata.source,
        score: parseFloat(score.toFixed(4)), // 余弦相举例
        similarity: (1 - parseFloat(score.toFixed(4))).toFixed(4), // 余弦相似度 = 1 - 余弦距离
        rawDistance: parseFloat(score.toFixed(4)) // 原始距离值，越小越相关
      })),
    }
  }

  // ── 完整 RAG 问答 ─────────────────────────────────────
  async query(question: string, topK = 3) {
    // const vectorStore = await PGVectorStore.initialize(
    //   this.embeddings,
    //   this.pgVectorStoreConfig
    // )
    const vectorStore = await this.getVectorStore()

    // Step 1：检索相关文档块
    const retrieved = await vectorStore.similaritySearchWithScore(
      question, topK,
    )

    if (!retrieved.length) {
      return { question, answer: '知识库中没有找到相关内容', sources: [] }
    }

    // score 是举例 越小越相关， 过滤掉 score > 0.5 的内容， 认为它们和问题不相关
    // score > 0.5 的才算相关的内容， 其他的过滤掉     
    const filtered = retrieved.filter(([, score]) => score <= 0.5);
    if (!filtered.length) {
      return { question, answer: '知识库中没有找到相关的内容', source: [] }

    }

    const context = filtered.map(([doc], i) => `[${i + 1}] ${doc.pageContent}`).join('\n\n')
    // Step 3：RAG Prompt，严格限制模型只能用参考资料回答
    const prompt = ChatPromptTemplate.fromMessages([
      [
        'system',
        `你是知识库问答助手，严格基于参考资料回答。
          规则：
          1. 只根据参考资料内容回答，不能使用资料外的知识
          2. 资料中没有相关信息，回答"知识库中暂无相关内容"
          3. 回答简洁准确，使用中文

          参考资料：
          {context}`,
      ],
      ['human', '{question}'],
    ])

    // Step 4：调用模型生成回答
    const chain = prompt.pipe(this.llm).pipe(new StringOutputParser())
    const answer = await chain.invoke({ context, question })

    return {
      question,
      answer,
      sources: retrieved.map(([doc, score]) => ({
        content: doc.pageContent,
        source: doc.metadata.source,
        similarity: (1 - parseFloat(score.toFixed(4))).toFixed(4), // 余弦相似度 = 1 - 余弦距离
        sorce: parseFloat(score.toFixed(4)) // 距离值，越小越相关（0-1）
      })),
    }
  }

  async getStatus() {
    try {
      // 查询pgvector数据库中已经存在的向量数量
      const results = await this.pgPool.query(`
        SELECT COUNT(*) FROM ${this.pgVectorStoreConfig.tableName}
        WHERE collection_id = (SELECT uuid FROM langchain_pg_collection WHERE name = $1)`, [this.pgVectorStoreConfig.collectionName])
      const vectorCount = parseInt(results.rows[0].count, 10)
      return {
        model: 'pgvector',
        loaded: vectorCount > 0,
        vectorCount,
        collection: this.pgVectorStoreConfig.collectionName,
        message: vectorCount > 0
          ? `已加载 ${vectorCount} 篇文档`
          : '知识库为空，请先加载文档',
      }

    } catch {
      return {
        model: 'pgvector',
        loaded: false,
        vectorCount: 0,
        message: '知识库为空，请先加载文档',
      }
    }
  }

  clearKonwledage() {
    this.pgPool.query(`
      DELETE FROM ${this.pgVectorStoreConfig.tableName}
      WHERE collection_id = (SELECT uuid FROM langchain_pg_collection WHERE name = $1)
    `, [this.pgVectorStoreConfig.collectionName])
    // 清空向量表
    this.pgPool.query(`
      DELETE FROM ${this.pgVectorStoreConfig.collectionTableName}
      WHERE collection_id = (SELECT uuid FROM langchain_pg_collection WHERE name = $1)
    `, [this.pgVectorStoreConfig.collectionName])

    this.docCount = 0
    return { success: true, message: '知识库已清空' }
  }

  // 模块销毁时关闭连接池
  async onModuleDestroy() {
    await this.pgPool.end()
    console.log('pgVector 连接池已关闭')
  }
}
