import { spawnSync } from 'node:child_process';
import { lookup } from 'node:dns/promises';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

if (!process.env.POC_MCP_TOKEN || !process.env.POC_HOOK_TOKEN) {
  throw new Error('Integration requires its own MCP/API token and webhook token.');
}

const patch = {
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
    toolFilter: { include: ['read_product'] },
  } } },
};

if (process.argv.includes('--host-api')) {
  patch.mcp.servers.digitech.url = 'http://host.docker.internal:18822/mcp';
  patch.mcp.servers.digitech.toolFilter.include.push('read_video_job');
  const configured = spawnSync(process.execPath, ['dist/index.js', 'config', 'get', 'tools.allow', '--json'], {
    encoding: 'utf8',
  });
  if (configured.status !== 0) throw new Error('The Gateway tool allowlist could not be read');
  const allow = JSON.parse(configured.stdout);
  patch.tools = { allow: [...new Set([...allow, 'digitech__read_video_job'])] };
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
  const { address } = await lookup('poc-browser', { family: 4 });
  patch.browser = {
    enabled: true,
    profiles: { poc: { cdpUrl: `http://${address}:9223` } },
    ssrfPolicy: {
      dangerouslyAllowPrivateNetwork: false,
      allowedHostnames: [address, 'poc-api', 'wordpress'],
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
