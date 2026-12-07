// Public comments & reviews for the Burhan Nexus website.
// Pure logic (no Netlify imports) so it can be tested with a mock store.
import { createHash, randomUUID } from 'node:crypto';

// SHA-256 of the owner key (the key itself is NOT stored in the repository).
export const OWNER_KEY_SHA256 = 'c0a6e36bcfa4ba662e98d6b915a22b8493f8f4e26dc733825f29ba8cfa958669';
// Owner push notifications via the free ntfy app (subscribe to this topic on the phone).
export const NTFY_TOPIC = 'burhan-nexus-b7e1f4dc2da4950a';
export const SITE = 'https://burhannexus.netlify.app';

const sha = (s) => createHash('sha256').update(String(s)).digest('hex');
const clean = (s, max) => String(s ?? '').replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '').replace(/\r\n?/g, '\n').trim().slice(0, max);
const json = (status, body) => new Response(JSON.stringify(body), {
  status, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' },
});

export const isOwner = (key) => !!key && sha(key) === OWNER_KEY_SHA256;

async function load(store) {
  const d = await store.get('data', { type: 'json' });
  return d && Array.isArray(d.comments) ? d : { comments: [], reactions: {}, rate: {} };
}

/** Public view: counts only, never IPs. */
function view(d, viewer) {
  const r = d.reactions || {};
  const counts = (id) => {
    const m = r[id] || {}; let like = 0, dislike = 0;
    for (const v of Object.values(m)) v === 'like' ? like++ : dislike++;
    return { likes: like, dislikes: dislike, mine: viewer ? (m[viewer] || null) : null };
  };
  const comments = [...d.comments].sort((a, b) => b.createdAt - a.createdAt).map((c) => ({
    id: c.id, name: c.name, rating: c.rating, text: c.text, createdAt: c.createdAt, owner: !!c.owner, ...counts(c.id),
    replies: (c.replies || []).map((x) => ({ id: x.id, name: x.name, text: x.text, createdAt: x.createdAt, owner: !!x.owner, ...counts(x.id) })),
  }));
  const rated = d.comments.filter((c) => c.rating >= 1 && c.rating <= 5);
  const avg = rated.length ? rated.reduce((s, c) => s + c.rating, 0) / rated.length : 0;
  const dist = [5, 4, 3, 2, 1].map((n) => rated.filter((c) => c.rating === n).length);
  return { comments, summary: { average: Math.round(avg * 10) / 10, count: rated.length, distribution: dist } };
}

/**
 * @param req     Request
 * @param ip      client IP (used only as a salted hash for one-reaction-per-person and rate limiting)
 * @param store   { get(key,{type:'json'}), setJSON(key,value) }
 * @param notify  async (title, message, url) => void
 */
export async function handle(req, ip, store, notify) {
  const viewer = sha('bn-salt:' + (ip || 'unknown')).slice(0, 24);
  if (req.method === 'GET') return json(200, view(await load(store), viewer));
  if (req.method !== 'POST') return json(405, { error: 'Method not allowed' });

  let b;
  try { b = await req.json(); } catch { return json(400, { error: 'Invalid request' }); }
  if (b && b.website) return json(200, { ok: true }); // honeypot: silently ignore bots

  const d = await load(store);
  d.reactions = d.reactions || {}; d.rate = d.rate || {};
  const owner = isOwner(b.ownerKey);
  const now = Date.now();
  const find = (id) => {
    for (const c of d.comments) {
      if (c.id === id) return { c };
      const r = (c.replies || []).find((x) => x.id === id);
      if (r) return { c, r };
    }
    return null;
  };
  const limited = () => {
    if (owner) return false;
    const list = (d.rate[viewer] || []).filter((t) => now - t < 10 * 60 * 1000);
    d.rate[viewer] = list;
    if (list.length >= 5) return true;
    list.push(now);
    // drop old rate entries
    for (const k of Object.keys(d.rate)) if (!d.rate[k].some((t) => now - t < 10 * 60 * 1000)) delete d.rate[k];
    return false;
  };

  switch (b.action) {
    case 'comment': {
      const name = owner ? 'Burhan Nexus' : clean(b.name, 60);
      const text = clean(b.text, 1500);
      const rating = owner ? null : Number(b.rating);
      if (!name) return json(400, { error: 'Please enter your name.' });
      if (text.length < 2) return json(400, { error: 'Please write a comment.' });
      if (!owner && !(Number.isInteger(rating) && rating >= 1 && rating <= 5)) return json(400, { error: 'Please give a rating from 1 to 5 stars.' });
      if (limited()) return json(429, { error: 'Too many comments. Please try again in a few minutes.' });
      const c = { id: randomUUID(), name, rating, text, createdAt: now, owner, replies: [] };
      d.comments.push(c);
      await store.setJSON('data', d);
      if (!owner) await notify('New comment (' + '★'.repeat(rating) + '☆'.repeat(5 - rating) + ')', name + ': ' + text, SITE + '/contact/#comments');
      return json(200, view(d, viewer));
    }
    case 'reply': {
      const t = find(b.parentId);
      if (!t || t.r) return json(404, { error: 'Comment not found.' });
      const name = owner ? 'Burhan Nexus' : clean(b.name, 60);
      const text = clean(b.text, 1000);
      if (!name) return json(400, { error: 'Please enter your name.' });
      if (text.length < 2) return json(400, { error: 'Please write a reply.' });
      if (limited()) return json(429, { error: 'Too many replies. Please try again in a few minutes.' });
      t.c.replies = t.c.replies || [];
      t.c.replies.push({ id: randomUUID(), name, text, createdAt: now, owner });
      await store.setJSON('data', d);
      if (!owner) await notify('New reply on ' + t.c.name + "'s comment", name + ': ' + text, SITE + '/contact/#comments');
      return json(200, view(d, viewer));
    }
    case 'react': {
      if (!find(b.id)) return json(404, { error: 'Comment not found.' });
      if (!['like', 'dislike', 'none'].includes(b.value)) return json(400, { error: 'Invalid reaction.' });
      const m = (d.reactions[b.id] = d.reactions[b.id] || {});
      if (b.value === 'none') delete m[viewer]; else m[viewer] = b.value;
      await store.setJSON('data', d);
      return json(200, view(d, viewer));
    }
    case 'delete': {
      if (!owner) return json(403, { error: 'Only the owner can delete.' });
      const t = find(b.id);
      if (!t) return json(404, { error: 'Not found.' });
      if (t.r) t.c.replies = t.c.replies.filter((x) => x.id !== b.id);
      else d.comments = d.comments.filter((x) => x.id !== b.id);
      delete d.reactions[b.id];
      await store.setJSON('data', d);
      return json(200, view(d, viewer));
    }
    case 'checkOwner':
      return owner ? json(200, { ok: true }) : json(403, { error: 'Wrong owner key.' });
    default:
      return json(400, { error: 'Unknown action.' });
  }
}

export async function ntfy(title, message, url) {
  try {
    await fetch('https://ntfy.sh/' + NTFY_TOPIC, {
      method: 'POST',
      headers: { Title: title.replace(/[^\x20-\x7E]/g, '*'), Click: url, Tags: 'speech_balloon', Priority: 'high' },
      body: message.slice(0, 1000),
    });
  } catch { /* notification failure must never block a comment */ }
}
