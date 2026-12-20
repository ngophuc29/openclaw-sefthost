import { cp, mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

const stateDir = process.env.OPENCLAW_STATE_DIR;
const configFile = process.env.OPENCLAW_CONFIG_PATH;
const hostPort = Number(process.env.OPENCLAW_HOST_PORT);
const chatModel = process.env.OPENCLAW_CHAT_MODEL?.trim();
const ollamaBaseUrl = process.env.OLLAMA_BASE_URL?.trim();

if (!Number.isInteger(hostPort) || hostPort < 1 || hostPort > 65535) {
  throw new Error('OPENCLAW_HOST_PORT must be a valid TCP port');
}
if (chatModel && !/^[^/\s]+\/\S+$/.test(chatModel)) {
  throw new Error('OPENCLAW_CHAT_MODEL must use provider/model');
}

const agentIds = ['content-agent', 'review-agent', 'video-agent'];
const masterWorkspace = join(stateDir, 'workspaces');
await mkdir(masterWorkspace, { recursive: true, mode: 0o700 });

for (const id of agentIds) {
  await cp(join('/opt/workspaces', id), join(masterWorkspace, id), {
    recursive: true,
    force: false,
  });
}

const config = {
  gateway: {
    mode: 'local',
    bind: 'lan',
    auth: { mode: 'token' },
    controlUi: {
      allowedOrigins: [`http://127.0.0.1:${hostPort}`, `http://localhost:${hostPort}`],
    },
  },
  browser: { enabled: false, extensionRelay: { allowLegacyAuth: false } },
  ...(chatModel?.startsWith('ollama/') && ollamaBaseUrl ? {
    models: {
      providers: {
        ollama: {
          api: 'ollama',
          apiKey: 'ollama-local',
          baseUrl: ollamaBaseUrl,
          models: [{ id: chatModel.slice('ollama/'.length), name: chatModel.slice('ollama/'.length) }],
        },
      },
    },
  } : {}),
  tools: {
    allow: ['read', 'session_status', 'sessions_spawn', 'subagents', 'agents_wait', 'digitech__read_product', 'digitech__read_video_job', 'digitech__campaign_content', 'video_generate', 'image_generate', 'tts'],
    deny: [
      'exec', 'process', 'browser', 'nodes', 'gateway', 'group:web',
      'web_search', 'web_fetch', 'message', 'cron', 'automations',
    ],
    elevated: { enabled: false },
    agentToAgent: { enabled: false },
    sessions: { visibility: 'tree' },
  },
  agents: {
    ownership: 'explicit',
    defaults: {
      systemAgent: { agentId: 'content-agent' },
      skipBootstrap: true,
      ...(chatModel ? { model: { primary: chatModel } } : {}),
    },
    entries: Object.fromEntries(agentIds.map((id) => [id, {
      name: id,
      workspace: join(masterWorkspace, id),
      ...(id === 'content-agent' ? { subagents: { allowAgents: ['review-agent'] } } : {}),
    }])),
  },
};

try {
  await writeFile(configFile, JSON.stringify(config, null, 2) + '\n', {
    flag: 'wx',
    mode: 0o600,
  });
  console.log('Initialized OpenClaw PoC configuration and agent workspaces.');
} catch (error) {
  if (error.code !== 'EEXIST') throw error;
  console.log('Kept existing OpenClaw configuration and workspace files.');
}
