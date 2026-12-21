import { spawnSync } from 'node:child_process';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

if (!process.env.POC_MCP_TOKEN || !process.env.POC_HOOK_TOKEN) {
  throw new Error('Integration requires its own MCP/API token and webhook token.');
}

const patch = {
  browser: { extensionRelay: { allowLegacyAuth: false } },
  gateway: {
    http: { endpoints: { responses: {
      enabled: true,
      files: { allowUrl: false },
      images: { allowUrl: false },
    } } },
  },
  hooks: {
    enabled: true,
    token: '${POC_HOOK_TOKEN}',
    path: '/hooks',
    allowedAgentIds: ['review-agent'],
    allowRequestSessionKey: false,
  },
  mcp: { servers: { digitech: {
    url: 'http://poc-api:18820/mcp',
    transport: 'streamable-http',
    headers: { Authorization: 'Bearer ${POC_MCP_TOKEN}' },
    toolFilter: { include: ['read_product', 'campaign_content'] },
  } } },
};

if (process.argv.includes('--host-api')) {
  patch.mcp.servers.digitech.url = 'http://host.docker.internal:18822/mcp';
  patch.mcp.servers.digitech.toolFilter.include.push('read_video_job');
}
const configured = spawnSync(process.execPath, ['dist/index.js', 'config', 'get', 'tools.allow', '--json'], {
  encoding: 'utf8',
});
if (configured.status !== 0) throw new Error('The Gateway tool allowlist could not be read');
const allow = JSON.parse(configured.stdout);
const mcpTools = patch.mcp.servers.digitech.toolFilter.include.map((tool) => `digitech__${tool}`);
patch.tools = { allow: [...new Set([...allow, ...mcpTools])] };

if (process.argv.includes('--catalog-chat')) {
  const existing = spawnSync(process.execPath, ['dist/index.js', 'config', 'get', 'plugins', '--json'], { encoding: 'utf8' });
  if (existing.status !== 0 && !`${existing.stdout}${existing.stderr}`.includes('Config path is valid but unset')) {
    throw new Error('The Gateway plugin configuration could not be read');
  }
  const plugins = existing.status === 0 ? JSON.parse(existing.stdout) : {};
  const id = 'digitech-catalog-chat';
  const path = join(process.env.OPENCLAW_STATE_DIR ?? '/home/node/.openclaw', id);
  const url = new URL('/catalog/chat', patch.mcp.servers.digitech.url).href;
  patch.plugins = {
    ...(plugins.allow?.length && { allow: [...new Set([...plugins.allow, id])] }),
    load: { paths: [...new Set([...(plugins.load?.paths ?? []), path])] },
    entries: { [id]: { enabled: true, hooks: { allowConversationAccess: true }, config: { catalogUrl: url } } },
  };
}

if (process.argv.includes('--local-models')) {
  patch.models = { providers: { ollama: {
    api: 'ollama',
    apiKey: 'ollama-local',
    baseUrl: 'http://ollama:11434',
    models: [
      { id: 'qwen3:0.6b', name: 'Qwen3 0.6B', contextWindow: 8192, params: { num_ctx: 8192, keep_alive: '0s' } },
      { id: 'qwen3:1.7b', name: 'Qwen3 1.7B', contextWindow: 8192, params: { num_ctx: 8192, keep_alive: '0s' } },
    ],
  } } };
  patch.agents = { entries: {
    'content-agent': { model: 'ollama/qwen3:0.6b' },
    'review-agent': { model: 'ollama/qwen3:0.6b' },
  } };
}

if (process.argv.includes('--browser')) {
  patch.browser = {
    ...patch.browser,
    enabled: true,
    profiles: { poc: { cdpUrl: 'http://127.0.0.1:9222', attachOnly: true } },
    ssrfPolicy: {
      dangerouslyAllowPrivateNetwork: false,
      allowedHostnames: ['poc-api', 'wordpress'],
    },
  };
}

const dir = await mkdtemp(join(tmpdir(), 'poc-gateway-'));
try {
  const path = join(dir, 'patch.json');
  await writeFile(path, JSON.stringify(patch), { mode: 0o600 });
  const applied = spawnSync(process.execPath, ['dist/index.js', 'config', 'patch', '--file', path], { stdio: 'inherit' });
  process.exitCode = applied.status ?? 1;
} finally {
  await rm(dir, { recursive: true, force: true });
}
