import { spawnSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';

const stack = ['compose', '-f', 'compose.yaml', '-f', 'compose.integrations.yaml'];
const credentials = new Map((await readFile('.env', 'utf8')).split(/\r?\n/)
  .filter((line) => /^\w+=/.test(line)).map((line) => [line.slice(0, line.indexOf('=')), line.slice(line.indexOf('=') + 1)]));
const apiToken = credentials.get('POC_API_TOKEN');
if (!apiToken) throw new Error('Set POC_API_TOKEN in the local environment file first.');

function docker(args, input) {
  const result = spawnSync('docker', [...stack, ...args], {
    input,
    encoding: 'utf8',
    stdio: [input ? 'pipe' : 'ignore', 'pipe', 'pipe'],
    timeout: 180_000,
  });
  if (result.status !== 0) {
    throw new Error(`${args.slice(0, 3).join(' ')} failed: ${(result.stderr || result.stdout || result.error?.message || '').slice(-1500)}`);
  }
  return result.stdout.trim();
}

const output = 'artifacts/local-integrations';
await mkdir(output, { recursive: true });
const command = process.argv[2];

if (command === 'n8n') {
  const base = 'http://127.0.0.1:15678';
  const webhook = `${base}/webhook/poc-content-received`;
  const body = JSON.stringify({ jobId: 'POC-WEBHOOK-01' });
  const request = {
    method: 'POST', body, headers: { authorization: `Bearer ${apiToken}`, 'content-type': 'application/json' },
  };
  const current = await fetch(webhook, request);
  if (current.ok && (await current.json()).jobId === 'POC-WEBHOOK-01') {
    console.log('Existing PoC webhook returned the expected job ID.');
    process.exit(0);
  }
  const n8n = ['exec', '-T', 'n8n'];
  const importHelper = [
    'const fs=require("node:fs"); const cp=require("node:child_process");',
    'const file="/tmp/poc-n8n-credential.json";',
    'try {fs.writeFileSync(file,fs.readFileSync(0),{mode:0o600});',
    'process.exitCode=cp.spawnSync("n8n",["import:credentials","--input="+file],{stdio:"inherit"}).status ?? 1;}',
    'finally {fs.rmSync(file,{force:true});}',
  ].join(' ');
  docker([...n8n, 'node', '-e', importHelper], JSON.stringify([{
    id: 'pocContentAccess',
    name: 'PoC Content Access',
    type: 'httpHeaderAuth',
    data: { name: 'Authorization', value: `Bearer ${apiToken}` },
  }]));
  const loginFile = `${output}/n8n-owner-password.local`;
  const email = 'poc-owner@example.com';
  let password;
  let createdOwner = false;
  try {
    password = (await readFile(loginFile, 'utf8')).trim();
  } catch (error) {
    if (error.code !== 'ENOENT') throw error;
    password = 'PoC1' + randomBytes(18).toString('hex');
    createdOwner = true;
  }
  const authenticated = await fetch(`${base}/rest/${createdOwner ? 'owner/setup' : 'login'}`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(createdOwner
      ? { email, firstName: 'DigiTech', lastName: 'PoC', password }
      : { emailOrLdapLoginId: email, password }),
  });
  if (!authenticated.ok) throw new Error(`n8n login/setup HTTP ${authenticated.status}`);
  if (createdOwner) await writeFile(loginFile, password + '\n', { flag: 'wx', mode: 0o600 });
  const cookie = authenticated.headers.getSetCookie().map((value) => value.split(';')[0]).join('; ');
  if (!cookie) throw new Error('n8n did not return a login session');
  const headers = { cookie, 'content-type': 'application/json' };
  const { name, nodes, connections, settings } = JSON.parse(
    await readFile('poc-app/workflows/content-received.json', 'utf8'),
  );
  const saved = await fetch(`${base}/rest/workflows`, {
    method: 'POST', headers, body: JSON.stringify({ name, nodes, connections, settings, active: false }),
  });
  if (!saved.ok) throw new Error(`n8n workflow create HTTP ${saved.status}`);
  const { data: workflow } = await saved.json();
  const activate = await fetch(`${base}/rest/workflows/${encodeURIComponent(workflow.id)}/activate`, {
    method: 'POST', headers, body: JSON.stringify({ versionId: workflow.versionId }),
  });
  if (!activate.ok) throw new Error(`n8n workflow publish HTTP ${activate.status}`);
  const invalid = await fetch(webhook, { method: 'POST', body, headers: { 'content-type': 'application/json' } });
  const valid = await fetch(webhook, request);
  if (!valid.ok || ![401, 403].includes(invalid.status)) throw new Error(`n8n webhook HTTP ${valid.status}/${invalid.status}`);
  const reply = await valid.json();
  if (reply.jobId !== 'POC-WEBHOOK-01' || !reply.accepted) throw new Error('Webhook reply did not match job id');
  const evidence = { workflowId: workflow.id, accepted: valid.status, rejected: invalid.status, reply };
  await writeFile(`${output}/n8n-webhook.json`, JSON.stringify(evidence, null, 2) + '\n');
  console.log(evidence);
} else if (['wordpress', 'wordpress-media', 'wordpress-video-worker'].includes(command)) {
  const wp = ['run', '--rm', '--no-deps', '-T', 'wp-cli'];
  try {
    docker([...wp, 'core', 'is-installed']);
  } catch {
    const password = randomBytes(24).toString('hex');
    docker([...wp, 'core', 'install', '--url=http://127.0.0.1:18821',
      '--title=DigiTech OpenClaw PoC', '--admin_user=poc-admin', '--admin_email=admin@example.invalid',
      '--skip-email', '--prompt=admin_password'], password + '\n');
    await writeFile(`${output}/wp-admin-password.local`, password + '\n', { mode: 0o600 });
  }
  if (command === 'wordpress-video-worker') {
    const writer = 'poc-video-writer';
    const role = 'openclaw_draft_writer';
    const localFile = `${output}/wp-video-writer.local`;
    const roles = docker([...wp, 'role', 'list', '--field=role']).split(/\s+/);
    if (!roles.includes(role)) docker([...wp, 'role', 'create', role, 'OpenClaw Draft Writer']);
    docker([...wp, 'cap', 'add', role, 'read', 'edit_posts', 'upload_files']);
    const registered = docker([...wp, 'user', 'list', '--field=user_login']).split(/\s+/);
    if (!registered.includes(writer)) {
      docker([...wp, 'user', 'create', writer, 'video-worker@example.invalid',
        `--role=${role}`, '--porcelain']);
    } else {
      docker([...wp, 'user', 'set-role', writer, role]);
    }
    const caps = docker([...wp, 'cap', 'list', role]).split(/\s+/);
    if (caps.includes('publish_posts') || caps.includes('edit_others_posts')) {
      throw new Error('The WordPress draft writer has publication or delegated edit rights');
    }
    try {
      const existing = JSON.parse(await readFile(localFile, 'utf8'));
      if (existing.username !== writer || !existing.applicationPassword) throw new Error('Invalid local credential file');
      console.log('WordPress video writer already configured.');
      process.exit(0);
    } catch (error) {
      if (error.code !== 'ENOENT') throw error;
    }
    const applicationPassword = docker([...wp, 'user', 'application-password', 'create',
      writer, 'Local OpenClaw video worker', '--porcelain']);
    await writeFile(localFile, JSON.stringify({ username: writer, applicationPassword }) + '\n', {
      flag: 'wx', mode: 0o600,
    });
    console.log('Configured the local WordPress video writer.');
    process.exit(0);
  }
  const keyName = `PoC-${Date.now()}`;
  const appPassword = docker([...wp, 'user', 'application-password', 'create', 'poc-admin', keyName, '--porcelain']);
  const authorization = 'Basic ' + Buffer.from(`poc-admin:${appPassword}`).toString('base64');
  try {
    const endpoint = new URL('http://127.0.0.1:18821/');
    endpoint.searchParams.set('rest_route', '/wp/v2/posts');
    const response = await fetch(endpoint, {
      method: 'POST',
      headers: { authorization, 'content-type': 'application/json' },
      body: JSON.stringify({
        title: 'Bản nháp PoC: Bình giữ nhiệt S-01',
        content: 'Thông tin mẫu đã xác nhận: bình giữ nhiệt S-01, dung tích 500 ml, màu bạc.',
        status: 'draft',
      }),
    });
    if (!response.ok) throw new Error(`WordPress draft returned HTTP ${response.status}`);
    const draft = await response.json();
    endpoint.searchParams.set('rest_route', `/wp/v2/posts/${draft.id}`);
    endpoint.searchParams.set('context', 'edit');
    const check = await fetch(endpoint, { headers: { authorization } });
    if (!check.ok || (await check.json()).status !== 'draft') throw new Error('Draft confirmation failed');
    const evidence = { id: draft.id, status: draft.status, input: 'verified fixture', restStatus: response.status };
    if (command === 'wordpress-media') {
      const mediaEndpoint = new URL('http://127.0.0.1:18821/');
      mediaEndpoint.searchParams.set('rest_route', '/wp/v2/media');
      mediaEndpoint.searchParams.set('post', String(draft.id));
      const uploaded = await fetch(mediaEndpoint, {
        method: 'POST',
        headers: {
          authorization,
          'content-type': 'video/mp4',
          'content-disposition': 'attachment; filename="product-9x16.mp4"',
        },
        body: await readFile('artifacts/media/product-9x16.mp4'),
      });
      if (!uploaded.ok) throw new Error(`WordPress media upload HTTP ${uploaded.status}`);
      const media = await uploaded.json();
      if (media.post !== draft.id) throw new Error('Uploaded media is not linked to the draft');
      evidence.mediaId = media.id;
      evidence.mimeType = media.mime_type;
      evidence.uploadStatus = uploaded.status;
    }
    await writeFile(`${output}/${command === 'wordpress-media' ? 'wordpress-media' : 'wordpress-draft'}.json`,
      JSON.stringify(evidence, null, 2) + '\n');
    console.log(evidence);
  } finally {
    const entries = JSON.parse(docker([...wp, 'user', 'application-password', 'list', 'poc-admin', '--format=json']));
    const created = entries.find((entry) => entry.name === keyName);
    if (created) {
      docker([...wp, 'user', 'application-password', 'delete', 'poc-admin', created.uuid]);
    }
  }
} else {
  throw new Error('Select n8n, wordpress, wordpress-media, or wordpress-video-worker.');
}
