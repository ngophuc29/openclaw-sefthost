import { readFile } from 'node:fs/promises';

function esc(text) {
  return text.replace(/[&<>"']/g, (character) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  })[character]);
}

async function wordpress({ cmsUrl, credentialsPath }) {
  const { username, applicationPassword } = JSON.parse(await readFile(credentialsPath, 'utf8'));
  if (!username || !applicationPassword) throw new Error('WordPress draft writer is not configured');
  const authorization = 'Basic ' + Buffer.from(`${username}:${applicationPassword}`).toString('base64');

  async function request(route, { query = {}, json, bytes, headers = {} } = {}) {
    const endpoint = new URL('/', cmsUrl);
    endpoint.searchParams.set('rest_route', `/wp/v2/${route}`);
    for (const [key, value] of Object.entries(query)) endpoint.searchParams.set(key, value);
    const response = await fetch(endpoint, {
      method: json || bytes ? 'POST' : 'GET',
      headers: { authorization, ...(json ? { 'content-type': 'application/json' } : {}), ...headers },
      body: json ? JSON.stringify(json) : bytes,
      redirect: 'error',
      signal: AbortSignal.timeout(30_000),
    });
    if (!response.ok) throw new Error(`WordPress ${route} returned HTTP ${response.status}`);
    return response.json();
  }

  return request;
}

async function ensureDraft(request, { slug, id, title, content, excerpt }) {
  const posts = await request('posts', { query: { slug, status: 'any', context: 'edit' } });
  // WordPress may keep the slug empty for a draft. The deterministic title identifies it on retry.
  const matches = posts.length ? posts : await request('posts', {
    query: { search: id, status: 'any', context: 'edit' },
  });
  const post = matches.find((item) => item.title?.raw === title) ?? await request('posts', {
    json: { slug, title, content, excerpt, status: 'draft' },
  });
  if (post.status !== 'draft') throw new Error('The existing WordPress post is no longer a draft');
  return post;
}

export async function saveContentDraft({ cmsUrl, credentialsPath, job }) {
  const request = await wordpress({ cmsUrl, credentialsPath });
  const website = job.content.drafts.find(({ platform }) => platform === 'Website');
  const headings = new Set(website.outline.map((heading) => heading.trim()));
  const content = website.body.split(/\r?\n/).map((line) => line.trim()).filter(Boolean).map((line) => {
    const text = line.replace(/^#{1,6}\s+/, '');
    return headings.has(text) ? `<h2>${esc(text)}</h2>` : `<p>${esc(line)}</p>`;
  }).join('\n');
  const post = await ensureDraft(request, {
    slug: `openclaw-content-${job.id}`, id: job.id,
    title: `${website.title} [OpenClaw ${job.id}]`, content, excerpt: esc(website.metaDescription),
  });
  return { draftId: post.id, status: post.status };
}

export async function saveVideoDraft({ cmsUrl, credentialsPath, job, videoPath }) {
  const request = await wordpress({ cmsUrl, credentialsPath });
  const slug = `openclaw-video-${job.id}`;
  const post = await ensureDraft(request, {
    slug, id: job.id, title: `${job.brief.title} [OpenClaw ${job.id}]`,
    content: `<p>${esc(job.brief.description)}</p>`,
  });
  const mediaSlug = `${slug}-9x16`;
  const attachments = await request('media', { query: { parent: String(post.id), slug: mediaSlug } });
  const media = attachments[0] ?? await request('media', {
    query: { post: String(post.id), slug: mediaSlug },
    bytes: await readFile(videoPath),
    headers: {
      'content-type': 'video/mp4',
      'content-disposition': `attachment; filename="${mediaSlug}.mp4"`,
    },
  });
  const preview = new URL(media.source_url);
  if (preview.origin !== new URL(cmsUrl).origin || media.post !== post.id || media.mime_type !== 'video/mp4') {
    throw new Error('WordPress returned an invalid video attachment');
  }
  const saved = await request(`posts/${post.id}`, {
    json: {
      status: 'draft',
      content: `<p>${esc(job.brief.description)}</p><video controls src="${esc(preview.href)}"></video>`,
    },
  });
  if (saved.status !== 'draft') throw new Error('WordPress did not preserve the draft status');
  return { draftId: post.id, mediaId: media.id, previewUrl: preview.href };
}
