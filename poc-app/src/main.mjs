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
import { createVideoJobs } from './video-jobs.mjs';
import { saveContentDraft } from './wordpress-video.mjs';
import { briefSchema, channels, formatDrafts, loadProductCatalog, lookupProduct, outputSchema, resolveBrief } from './content-brief.mjs';
import { replyToCatalogPrompt } from './catalog-chat.mjs';
import { createOmniCatalog, mountOmniCatalog } from './omni-catalog.mjs';

const token = process.env.POC_API_TOKEN;
const reviewToken = process.env.POC_REVIEW_TOKEN;
const readToken = process.env.POC_READ_TOKEN;
const gatewayToken = process.env.OPENCLAW_GATEWAY_TOKEN;
const gatewayUrl = process.env.POC_GATEWAY_URL ?? 'http://127.0.0.1:18792';
const n8nWebhookUrl = process.env.POC_N8N_WEBHOOK_URL
  ?? (process.platform === 'win32' ? 'http://127.0.0.1:15678/webhook/poc-content-received' : undefined);
const dataDir = resolve(process.env.POC_DATA_DIR ?? '../artifacts/jobs');
const captionMode = process.env.POC_AGENT_MODE === 'caption';
const contentCms = process.env.POC_CONTENT_CMS === '1' ? {
  cmsUrl: process.env.POC_WP_URL ?? 'http://127.0.0.1:18821',
  credentialsPath: process.env.POC_WP_VIDEO_CREDENTIALS
    ?? new URL('../../artifacts/local-integrations/wp-video-writer.local', import.meta.url),
} : undefined;
if (!token || !reviewToken || token === reviewToken || !gatewayToken || (readToken && [token, reviewToken].includes(readToken))) {
  throw new Error('Set distinct API, reviewer and optional read-only tokens, plus OPENCLAW_GATEWAY_TOKEN');
}
await mkdir(dataDir, { recursive: true });
const omniCatalog = await createOmniCatalog(resolve(dataDir, 'omni-catalog.snapshot'));
if (omniCatalog.status().syncedAt) {
  console.log(`Loaded ${omniCatalog.status().count} services from the synced Omni catalog`);
} else if (process.env.POC_CATALOG_FILE) {
  const count = await loadProductCatalog(resolve(process.env.POC_CATALOG_FILE));
  console.log(`Loaded ${count} products from the local catalog file`);
}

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
          properties: {
            platform: { type: 'string', enum: channels }, title: textField, body: textField,
            cta: textField, caption: textField, hook: textField, script: textField, description: textField,
            metaDescription: textField,
            hashtags: { type: 'array', items: textField }, outline: { type: 'array', items: textField },
          },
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

function requireRead(header) {
  if ((readToken && authorized(header, readToken)) || authorized(header, reviewToken)) return;
  requireAccess(header);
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

const videoJobs = await createVideoJobs({ directory: dataDir, askAgent });

async function runJob(job) {
  try {
    const resolved = resolveBrief(job.brief);
    if (resolved.missingInfo.length) {
      job.status = 'NEEDS_INPUT';
      job.missingInfo = resolved.missingInfo;
      await save(job);
      return;
    }
    job.status = 'GENERATING';
    await save(job);
    const brief = JSON.stringify(resolved);
    try {
      if (captionMode) throw new Error('Local caption mode selected');
      const generation = await askAgent('content-agent', `Áp dụng skill campaign-content. Dữ liệu đã xác thực: ${brief}. Tạo đúng 5 bản nháp và gọi return_content_drafts. Mỗi bản có platform, title, body. Facebook thêm cta và hashtags, Website thêm metaDescription và outline, Zalo thêm cta, TikTok thêm caption, hook, script và YouTube thêm description, script. Chỉ dùng dữ kiện trong brief.`, job.id, draftTool);
      job.contentRun = generation.id;
      job.content = decode(generation.text, outputSchema);
      job.contentMethod = 'agent-structured';
    } catch (error) {
      job.structuredContentError = error instanceof z.ZodError ? 'Schema validation failed' : error.message;
      const approvedCaption = `${resolved.product.name}, ${resolved.product.fact}.`;
      const generation = await askAgent('content-agent', `Reply with exactly this Vietnamese sentence and nothing else: ${approvedCaption}`, `${job.id}-caption`);
      job.contentRun = generation.id;
      const caption = generation.text.trim().replace(/^(?:"|“)(.*)(?:"|”)$/u, '$1');
      if (caption !== approvedCaption) {
        throw new Error('Caption fallback did not preserve the exact approved facts');
      }
      job.content = formatDrafts(caption, resolved);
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
      job.review = /^PASS[.!]?$/i.test(review.text.trim())
        ? { decision: 'ready_for_human_review', issues: [] }
        : { decision: 'needs_revision', issues: ['Manual review required after the local model fallback.'] };
    }
    if (job.review.decision === 'needs_revision') {
      job.status = 'NEEDS_REVISION';
    } else {
      if (contentCms) job.cms = await saveContentDraft({ ...contentCms, job });
      job.status = 'DRAFT';
    }
  } catch (error) {
    job.status = 'FAILED';
    job.error = error instanceof SyntaxError || error instanceof z.ZodError
      ? 'Agent output failed schema validation'
      : error.message;
  }
  if (n8nWebhookUrl && ['DRAFT', 'NEEDS_REVISION'].includes(job.status)) {
    try {
      const result = await fetch(n8nWebhookUrl, {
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
  }
  await save(job);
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
    requireRead(header);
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
class VideoController {
  create(header, key, input) {
    requireAccess(header);
    return videoJobs.create(key, input);
  }

  get(header, id) {
    requireRead(header);
    return videoJobs.get(id);
  }

  retry(header, id) {
    requireAccess(header);
    return videoJobs.retry(id);
  }

  approve(header, id) {
    requireAccess(header, reviewToken);
    return videoJobs.approve(id);
  }

  asset(header, id, name) {
    requireRead(header);
    return videoJobs.asset(id, name);
  }
}

Controller('video-jobs')(VideoController);
const videoEndpoint = [
  ['create', Post(), 202],
  ['get', Get(':id'), 200],
  ['retry', Post(':id/retry'), 202],
  ['approve', Post(':id/approve'), 200],
  ['asset', Get(':id/assets/:name'), 200],
];
for (const [method, route, status] of videoEndpoint) {
  const target = VideoController.prototype;
  const property = Object.getOwnPropertyDescriptor(target, method);
  route(target, method, property);
  HttpCode(status)(target, method, property);
  Headers('authorization')(target, method, 0);
  if (method !== 'create') Param('id')(target, method, 1);
}
Headers('idempotency-key')(VideoController.prototype, 'create', 1);
Body()(VideoController.prototype, 'create', 2);
Param('name')(VideoController.prototype, 'asset', 2);

Module({ controllers: [PocController, VideoController] })(PocModule);
const app = await NestFactory.create(PocModule, { logger: ['error', 'warn'] });
const express = app.getHttpAdapter().getInstance();
mountOmniCatalog(express, omniCatalog, (header) => authorized(header, reviewToken));
const catalogChatInput = z.object({ message: z.string().trim().min(1).max(4000) }).strict();
express.post('/catalog/chat', (req, res, next) => {
  if (!authorized(req.headers.authorization, token)) return res.status(401).json({ error: 'Unauthorized' });
  return next();
}, json({ limit: '32kb' }), (req, res) => {
  const input = catalogChatInput.safeParse(req.body);
  if (!input.success) return res.status(400).json({ error: 'Invalid catalog question' });
  return res.json({ text: replyToCatalogPrompt(input.data.message) ?? null });
});
express.all('/mcp', (req, res, next) => {
  if (!authorized(req.headers.authorization, token)) return res.status(401).json({ error: 'Unauthorized' });
  return next();
});
express.post('/mcp', json({ limit: '64kb' }), async (req, res) => {
  const server = new McpServer({ name: 'digitech-catalog-poc', version: '0.1.0' });
  server.registerTool('read_product', {
    description: 'Read verified facts for an exact code in the local product catalog.',
    inputSchema: {
      productId: z.string().regex(/^[A-Za-z0-9_-]{1,60}$/),
      requestTag: z.string().regex(/^UI-[A-F0-9]{12}$/).optional(),
    },
    annotations: { readOnlyHint: true },
  }, async ({ productId, requestTag }) => {
    const product = lookupProduct(productId);
    if (requestTag && product) {
      const traceDir = resolve(dataDir, 'mcp-traces');
      await mkdir(traceDir, { recursive: true });
      await writeFile(resolve(traceDir, `${requestTag}.json`), JSON.stringify({
        tool: 'read_product', productId, at: new Date().toISOString(),
      }) + '\n', { mode: 0o600 });
    }
    return {
      ...(!product ? { isError: true } : {}),
      content: [{ type: 'text', text: product ? JSON.stringify(product) : 'Product not found' }],
    };
  });
  server.registerTool('campaign_content', {
    description: 'Validate a catalog ID or JSON brief and apply the campaign-content skill to preview five drafts.',
    inputSchema: {
      command: z.string().trim().min(1).max(3000)
        .describe('Exact catalog code, such as POC-KE-03, or a serialized JSON brief. Exclude surrounding request text.'),
      requestTag: z.string().regex(/^UI-[A-F0-9]{12}$/).optional(),
    },
    annotations: { readOnlyHint: true },
  }, async ({ command, requestTag }) => {
    let input = { productId: command };
    if (command.startsWith('{')) {
      try { input = JSON.parse(command); } catch { input = undefined; }
    }
    const parsed = briefSchema.safeParse(input);
    if (!parsed.success) {
      return { isError: true, content: [{ type: 'text', text: 'Supply a catalog code or a valid JSON product brief.' }] };
    }
    const resolved = resolveBrief(parsed.data);
    const { product, missingInfo } = resolved;
    const drafts = missingInfo.length ? [] : formatDrafts(`${product.name}, ${product.fact}.`, resolved).drafts;
    const result = { skill: 'campaign-content', briefId: product.id, drafts, missingInfo };
    if (requestTag && !parsed.data.product && ['POC-KE-03', 'POC-INCOMPLETE'].includes(product.id)) {
      const traceDir = resolve(dataDir, 'mcp-traces');
      await mkdir(traceDir, { recursive: true });
      await writeFile(resolve(traceDir, `${requestTag}.json`), JSON.stringify(result) + '\n', { mode: 0o600 });
    }
    return { content: [{ type: 'text', text: JSON.stringify(result) }] };
  });
  if (process.env.POC_VIDEO_WORKER === '1') {
    server.registerTool('read_video_job', {
      description: 'Read the current status and preview for a local video job when the user provides its ID.',
      inputSchema: { jobId: z.string().regex(/^[a-f0-9]{24}$/) },
      annotations: { readOnlyHint: true },
    }, async ({ jobId }) => {
      try {
        const job = await videoJobs.get(jobId);
        const result = { jobId, status: job.status, cms: job.cms, exports: job.exports, error: job.error?.code };
        return { content: [{ type: 'text', text: JSON.stringify(result) }] };
      } catch (error) {
        if (!(error instanceof HttpException) || error.getStatus() !== 404) throw error;
        return { isError: true, content: [{ type: 'text', text: 'Video job not found' }] };
      }
    });
  }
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
express.post('/video-jobs', json({ limit: '1400kb' }));
await app.listen(Number(process.env.POC_APP_PORT ?? 18822), process.env.POC_APP_BIND ?? '127.0.0.1');
