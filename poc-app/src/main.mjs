import 'reflect-metadata';
import { mkdir, readFile, readdir, rename, writeFile } from 'node:fs/promises';
import { createHash, randomUUID, timingSafeEqual } from 'node:crypto';
import { resolve } from 'node:path';
import { Body, Controller, Get, Headers, HttpCode, HttpException, Module, Param, Post } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { json } from 'express';
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/streamableHttp.js';
import { z } from 'zod';

const token = process.env.POC_API_TOKEN;
const reviewToken = process.env.POC_REVIEW_TOKEN;
const gatewayToken = process.env.OPENCLAW_GATEWAY_TOKEN;
const gatewayUrl = process.env.POC_GATEWAY_URL ?? 'http://127.0.0.1:18792';
const dataDir = resolve(process.env.POC_DATA_DIR ?? '../artifacts/jobs');
const captionMode = process.env.POC_AGENT_MODE === 'caption';
if (!token || !reviewToken || token === reviewToken || !gatewayToken) {
  throw new Error('Set distinct POC_API_TOKEN and POC_REVIEW_TOKEN, and set OPENCLAW_GATEWAY_TOKEN');
}
await mkdir(dataDir, { recursive: true });

const channels = ['Facebook', 'Website', 'Zalo', 'TikTok', 'YouTube'];
const physicalProduct = {
  id: 'POC-BINH-01',
  name: 'Bình giữ nhiệt S-01',
  capacity: '500 ml',
  color: 'bạc',
  audience: 'nhân viên văn phòng',
  cta: 'Xem thông tin sản phẩm',
};
const briefSchema = z.object({
  productId: z.literal(physicalProduct.id),
  ctaUrl: z.string().url().startsWith('https://').optional(),
}).strict();
const outputSchema = z.object({
  drafts: z.array(z.object({
    platform: z.enum(['Facebook', 'Website', 'Zalo', 'TikTok', 'YouTube']),
    title: z.string().min(1).max(180),
    body: z.string().min(1).max(1500),
  })).length(5).refine((items) => new Set(items.map(({ platform }) => platform)).size === channels.length),
});
const reviewSchema = z.object({
  decision: z.enum(['needs_revision', 'ready_for_human_review']),
  issues: z.array(z.string()).max(10),
});
const textField = { type: 'string' };
const draftTool = {
  type: 'function',
  name: 'return_content_drafts',
  description: 'Return five drafts based only on the verified product brief.',
  parameters: {
    type: 'object',
    properties: {
      drafts: {
        type: 'array',
        items: {
          type: 'object',
          properties: { platform: { type: 'string', enum: channels }, title: textField, body: textField },
          required: ['platform', 'title', 'body'],
          additionalProperties: false,
        },
      },
    },
    required: ['drafts'],
    additionalProperties: false,
  },
};
const reviewTool = {
  type: 'function',
  name: 'return_content_review',
  description: 'Return the review verdict and issues for the provided draft.',
  parameters: {
    type: 'object',
    properties: {
      decision: { type: 'string', enum: ['needs_revision', 'ready_for_human_review'] },
      issues: { type: 'array', items: textField },
    },
    required: ['decision', 'issues'],
    additionalProperties: false,
  },
};
const running = new Map();

function authorized(header, secret) {
  const provided = Buffer.from(header ?? '');
  const expected = Buffer.from(`Bearer ${secret}`);
  return provided.length === expected.length && timingSafeEqual(provided, expected);
}

function requireAccess(header, secret = token) {
  if (!authorized(header, secret)) throw new HttpException('Unauthorized', 401);
}

async function save(job) {
  const file = resolve(dataDir, `${job.id}.json`);
  const pending = `${file}.${randomUUID()}.tmp`;
  await writeFile(pending, JSON.stringify(job, null, 2) + '\n', { flag: 'wx', mode: 0o600 });
  await rename(pending, file);
}

async function fetchJob(id) {
  if (!/^[a-f0-9]{24}$/.test(id)) throw new HttpException('Job not found', 404);
  try {
    return JSON.parse(await readFile(resolve(dataDir, `${id}.json`), 'utf8'));
  } catch (error) {
    if (error.code === 'ENOENT') throw new HttpException('Job not found', 404);
    throw error;
  }
}

for (const file of await readdir(dataDir)) {
  if (!/^[a-f0-9]{24}\.json$/.test(file)) continue;
  const job = await fetchJob(file.slice(0, -5));
  if (['QUEUED', 'GENERATING', 'REVIEWING'].includes(job.status)) {
    job.status = 'INTERRUPTED';
    job.error = 'Worker restarted before completion; create an explicit retry with a new key';
    await save(job);
  }
}

function decode(text, schema) {
  const cleaned = text.trim().replace(/^\x60{3}(?:json)?\s*|\s*\x60{3}$/g, '');
  return schema.parse(JSON.parse(cleaned));
}

async function askAgent(agent, input, jobId, tool) {
  const response = await fetch(new URL('/v1/responses', gatewayUrl), {
    method: 'POST',
    headers: {
      authorization: `Bearer ${gatewayToken}`,
      'content-type': 'application/json',
      'x-openclaw-agent-id': agent,
      'x-openclaw-session-key': `agent:${agent}:poc-${jobId}`,
    },
    body: JSON.stringify({
      model: 'openclaw', input, stream: false,
      ...(tool ? { tools: [tool], tool_choice: { type: 'function', name: tool.name } } : {}),
    }),
    signal: AbortSignal.timeout(180_000),
  });
  if (!response.ok) throw new Error(`Gateway HTTP ${response.status} (${agent})`);
  const body = await response.json();
  const text = tool
    ? body.output?.find((item) => item.type === 'function_call' && item.name === tool.name)?.arguments
    : body.output?.flatMap((item) => item.content ?? []).filter((item) => item.type === 'output_text')
      .map((item) => item.text).join('\n');
  if (!text) throw new Error(`Missing agent output (${agent})`);
  return { id: body.id, text };
}

function fromVerifiedCaption(caption) {
  const facts = /S-01/i.test(caption) && /500\s*ml/i.test(caption) && /bạc/i.test(caption);
  if (!facts || !/^[\p{L}\p{N}\s.,:;!?–—-]+$/u.test(caption) || caption.length > 180) {
    throw new Error('Caption did not match the verified demo facts');
  }
  return outputSchema.parse({ drafts: [
    { platform: 'Facebook', title: 'Bình giữ nhiệt S-01', body: `${caption}\n${physicalProduct.cta}. #BinhGiuNhiet #S01` },
    { platform: 'Website', title: 'Bình giữ nhiệt S-01 500 ml', body: `Thông tin sản phẩm\n${caption}\n${physicalProduct.cta}.` },
    { platform: 'Zalo', title: 'Thông tin sản phẩm S-01', body: `${caption}\n${physicalProduct.cta}.` },
    { platform: 'TikTok', title: 'Giới thiệu S-01', body: `Mở cảnh sản phẩm. Lời giới thiệu: ${caption}\nKết cảnh: ${physicalProduct.cta}.` },
    { platform: 'YouTube', title: 'Giới thiệu bình giữ nhiệt S-01', body: `Mở đầu: ${caption}\nKết thúc: ${physicalProduct.cta}.` },
  ] });
}

async function runJob(job) {
  try {
    job.status = 'GENERATING';
    await save(job);
    const brief = JSON.stringify({ ...physicalProduct, ...job.brief });
    try {
      if (captionMode) throw new Error('Local caption mode selected');
      const generation = await askAgent('content-agent', `Dùng dữ liệu đã xác thực ${brief}. Tạo đúng 5 bản nháp: Facebook, Website, Zalo, TikTok, YouTube, mỗi body dưới 20 từ. Chỉ dùng dữ kiện trong brief. Gọi return_content_drafts để trả kết quả.`, job.id, draftTool);
      job.contentRun = generation.id;
      job.content = decode(generation.text, outputSchema);
      job.contentMethod = 'agent-structured';
    } catch (error) {
      job.structuredContentError = error instanceof z.ZodError ? 'Schema validation failed' : error.message;
      const generation = await askAgent('content-agent', 'Reply with exactly this Vietnamese sentence and nothing else: Bình giữ nhiệt S-01, dung tích 500 ml, màu bạc.', `${job.id}-caption`);
      job.contentRun = generation.id;
      const caption = generation.text.trim();
      if (caption !== 'Bình giữ nhiệt S-01, dung tích 500 ml, màu bạc.') {
        throw new Error('Caption fallback did not preserve the exact approved fixture');
      }
      job.content = fromVerifiedCaption(caption);
      job.contentMethod = 'agent-caption-and-platform-templates';
    }
    job.status = 'REVIEWING';
    await save(job);
    try {
      if (captionMode) throw new Error('Local caption mode selected');
      const review = await askAgent('review-agent', `Brief: ${brief}. Kiểm tra bản nháp: ${JSON.stringify(job.content)}. Ghi issues khi có thông tin ngoài brief hoặc có vấn đề định dạng. Gọi return_content_review để trả kết quả.`, job.id, reviewTool);
      job.reviewRun = review.id;
      job.review = decode(review.text, reviewSchema);
    } catch (error) {
      job.structuredReviewError = error instanceof z.ZodError ? 'Schema validation failed' : error.message;
      const review = await askAgent('review-agent', `Verified facts and draft: ${brief} and ${JSON.stringify(job.content)}. Answer exactly PASS if only verified product facts are present. Otherwise answer exactly REVISE. Output one word only.`, `${job.id}-review`);
      job.reviewRun = review.id;
      job.review = review.text.trim() === 'PASS'
        ? { decision: 'ready_for_human_review', issues: [] }
        : { decision: 'needs_revision', issues: ['Manual review required after the local model fallback.'] };
    }
    job.status = job.review.decision === 'needs_revision' ? 'NEEDS_REVISION' : 'DRAFT';
  } catch (error) {
    job.status = 'FAILED';
    job.error = error instanceof SyntaxError || error instanceof z.ZodError
      ? 'Agent output failed schema validation'
      : error.message;
  }
  await save(job);
  if (process.env.POC_N8N_WEBHOOK_URL && ['DRAFT', 'NEEDS_REVISION'].includes(job.status)) {
    try {
      const result = await fetch(process.env.POC_N8N_WEBHOOK_URL, {
        method: 'POST',
        headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' },
        body: JSON.stringify({ jobId: job.id, status: job.status }),
        signal: AbortSignal.timeout(10_000),
      });
      const receipt = await result.json();
      job.n8nReceipt = result.ok && receipt.jobId === job.id && receipt.accepted
        ? { delivered: true, jobId: receipt.jobId }
        : { delivered: false, httpStatus: result.status };
    } catch {
      job.n8nReceipt = { delivered: false };
    }
    await save(job);
  }
}

class PocController {
  health() {
    return { status: 'ok', service: 'digitech-poc' };
  }

  async create(header, key, input) {
    requireAccess(header);
    const result = briefSchema.safeParse(input);
    if (!result.success || !/^[a-zA-Z0-9_-]{1,100}$/.test(key ?? '')) {
      throw new HttpException('Invalid brief or idempotency key', 400);
    }
    const id = createHash('sha256').update(key).digest('hex').slice(0, 24);
    const brief = result.data;
    if (running.has(id)) {
      const entry = running.get(id);
      if (JSON.stringify(entry.brief) !== JSON.stringify(brief)) throw new HttpException('Key already used', 409);
      return { jobId: id };
    }
    running.set(id, { brief });
    try {
      let existing;
      try {
        existing = await fetchJob(id);
      } catch (error) {
        if (!(error instanceof HttpException) || error.getStatus() !== 404) throw error;
      }
      if (existing) {
        if (JSON.stringify(existing.brief) !== JSON.stringify(brief)) throw new HttpException('Key already used', 409);
        running.delete(id);
        return { jobId: id, status: existing.status };
      }
      const job = { id, brief, status: 'QUEUED', createdAt: new Date().toISOString() };
      await save(job);
      void runJob(job).catch((error) => console.error('Draft persistence failed', error.code ?? 'unknown'))
        .finally(() => running.delete(id));
      return { jobId: id, status: 'QUEUED' };
    } catch (error) {
      running.delete(id);
      throw error;
    }
  }

  async read(header, id) {
    requireAccess(header);
    return fetchJob(id);
  }

  async approve(header, id) {
    requireAccess(header, reviewToken);
    const job = await fetchJob(id);
    if (job.status === 'APPROVED') return job;
    if (job.status !== 'DRAFT') throw new HttpException('Draft must pass review', 409);
    job.status = 'APPROVED';
    job.approvedAt = new Date().toISOString();
    await save(job);
    return job;
  }
}

Controller()(PocController);
const descriptor = (method) => Object.getOwnPropertyDescriptor(PocController.prototype, method);
Get('healthz')(PocController.prototype, 'health', descriptor('health'));
Post('drafts')(PocController.prototype, 'create', descriptor('create'));
HttpCode(202)(PocController.prototype, 'create', descriptor('create'));
Headers('authorization')(PocController.prototype, 'create', 0);
Headers('idempotency-key')(PocController.prototype, 'create', 1);
Body()(PocController.prototype, 'create', 2);
Get('drafts/:id')(PocController.prototype, 'read', descriptor('read'));
Headers('authorization')(PocController.prototype, 'read', 0);
Param('id')(PocController.prototype, 'read', 1);
Post('drafts/:id/approve')(PocController.prototype, 'approve', descriptor('approve'));
Headers('authorization')(PocController.prototype, 'approve', 0);
Param('id')(PocController.prototype, 'approve', 1);

class PocModule {}
Module({ controllers: [PocController] })(PocModule);
const app = await NestFactory.create(PocModule, { logger: ['error', 'warn'] });
const express = app.getHttpAdapter().getInstance();
express.all('/mcp', (req, res, next) => {
  if (!authorized(req.headers.authorization, token)) return res.status(401).json({ error: 'Unauthorized' });
  return next();
});
express.post('/mcp', json({ limit: '64kb' }), async (req, res) => {
  const server = new McpServer({ name: 'digitech-catalog-poc', version: '0.1.0' });
  server.registerTool('read_product', {
    description: 'Read verified facts for the one synthetic product in the PoC catalog.',
    inputSchema: { productId: z.literal(physicalProduct.id) },
    annotations: { readOnlyHint: true },
  }, async () => ({ content: [{ type: 'text', text: JSON.stringify(physicalProduct) }] }));
  const transport = new StreamableHTTPServerTransport({ sessionIdGenerator: undefined, enableJsonResponse: true });
  res.on('close', () => { void server.close().catch(() => {}); });
  try {
    await server.connect(transport);
    await transport.handleRequest(req, res, req.body);
  } catch {
    if (!res.headersSent) res.status(500).json({ error: 'MCP request failed' });
  }
});
express.all('/mcp', (_req, res) => res.sendStatus(405));
await app.listen(Number(process.env.POC_APP_PORT ?? 18822), process.env.POC_APP_BIND ?? '127.0.0.1');
