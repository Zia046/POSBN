// Burhan Nexus — public comments, replies, reactions, star ratings, admin notifications.
// Pure logic (no Netlify imports) so it can be tested with an in-memory store.
//
// Storage layout (Netlify Blobs store "site-comments"), one record per key so that
// simultaneous visitors never overwrite each other:
//   c/<id>                     comment JSON (includes its replies and private contact details)
//   r/<targetId>/<visitor>     reaction marker; value {v:'like'|'dislike'}; key list = counts
//   n/<time>_<id>              admin notification JSON
//   sub/<clientId>             idempotency record (same submission sent twice = one comment)
//   dup/<visitor>/<hash>       recent identical text from the same visitor (duplicate guard)
//   rl/<visitor>               recent submission times (rate limit)
import { createHash, randomUUID } from 'node:crypto';

export const OWNER_KEY_SHA256 = 'c0a6e36bcfa4ba662e98d6b915a22b8493f8f4e26dc733825f29ba8cfa958669'; // SHA-256 of the owner key (key itself is not in the repo)
export const NTFY_TOPIC = 'burhan-nexus-b7e1f4dc2da4950a';         // phone push notifications via the free ntfy app
export const SITE = 'https://burhannexus.netlify.app';
export const PAGE_SIZE = 10;

const sha = (s) => createHash('sha256').update(String(s)).digest('hex');
const json = (status, body) => new Response(JSON.stringify(body), {
  status, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' },
});
/** Plain text only: removes HTML tags and control characters. */
export const clean = (s, max) => String(s ?? '')
  .replace(/<[^>]*>/g, '')
  .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '')
  .replace(/\r\n?/g, '\n').replace(/\n{3,}/g, '\n\n').trim().slice(0, max);
// Forgiving: spaces and lower/upper case do not matter (keys are uppercase).
export const isOwner = (key) => !!key && sha(String(key).replace(/\s+/g, '').toUpperCase()) === OWNER_KEY_SHA256;

export function validMobile(m) {
  const d = String(m).replace(/[\s\-().]/g, '');
  return /^\+?\d{10,15}$/.test(d);
}
export function validEmail(e) {
  return /^[^\s@<>()]{1,64}@[^\s@<>()]+\.[A-Za-z]{2,24}$/.test(String(e)) && String(e).length <= 120;
}
/** Contact rule: at least one of mobile / email, each one valid if given. Returns error text or null. */
export function checkContact(mobile, email) {
  if (!mobile && !email) return 'Please provide at least one contact detail: Mobile Number or Email Address.';
  if (mobile && !validMobile(mobile)) return 'Please enter a valid mobile number (for example 03001234567 or +923001234567).';
  if (email && !validEmail(email)) return 'Please enter a valid email address (for example name@gmail.com).';
  return null;
}

async function allComments(store) {
  const { blobs } = await store.list({ prefix: 'c/' });
  const list = await Promise.all(blobs.map((b) => store.get(b.key, { type: 'json' })));
  return list.filter(Boolean);
}
async function reactionMap(store) {
  const { blobs } = await store.list({ prefix: 'r/' });
  const map = {};
  for (const b of blobs) {
    const [, target, visitor, v] = b.key.split('/');
    (map[target] = map[target] || {})[visitor] = v;
  }
  return map;
}
const counts = (map, id, viewer) => {
  const m = map[id] || {}; let likes = 0, dislikes = 0;
  for (const v of Object.values(m)) v === 'like' ? likes++ : dislikes++;
  return { likes, dislikes, mine: m[viewer] || null };
};
export function summarize(comments) {
  const rated = comments.filter((c) => !c.hidden && Number.isInteger(c.rating) && c.rating >= 1 && c.rating <= 5);
  const sum = rated.reduce((s, c) => s + c.rating, 0);
  return {
    average: rated.length ? Math.round((sum / rated.length) * 10) / 10 : 0,
    count: rated.length,
    comments: comments.filter((c) => !c.hidden).length,
    distribution: [5, 4, 3, 2, 1].map((n) => rated.filter((c) => c.rating === n).length),
  };
}

/** Public data: hidden items removed, NO contact details, no visitor ids. */
async function publicView(store, viewer, page) {
  const all = (await allComments(store)).sort((a, b) => b.createdAt - a.createdAt);
  const map = await reactionMap(store);
  const visible = all.filter((c) => !c.hidden);
  const p = Math.max(1, Number(page) || 1);
  const slice = visible.slice(0, p * PAGE_SIZE);
  const out = slice.map((c) => ({
    id: c.id, name: c.name, rating: c.rating ?? null, text: c.text, createdAt: c.createdAt, official: !!c.owner,
    ...counts(map, c.id, viewer),
    replies: (c.replies || []).filter((r) => !r.hidden).sort((a, b) => a.createdAt - b.createdAt).map((r) => ({
      id: r.id, name: r.name, text: r.text, createdAt: r.createdAt, official: !!r.owner, ...counts(map, r.id, viewer),
    })),
  }));
  return { comments: out, page: p, total: visible.length, hasMore: visible.length > slice.length, summary: summarize(all) };
}

async function adminView(store) {
  const all = (await allComments(store)).sort((a, b) => b.createdAt - a.createdAt);
  const map = await reactionMap(store);
  const { blobs } = await store.list({ prefix: 'n/' });
  const notes = (await Promise.all(blobs.map((b) => store.get(b.key, { type: 'json' })))).filter(Boolean)
    .sort((a, b) => b.createdAt - a.createdAt).slice(0, 300);
  return {
    comments: all.map((c) => ({ ...c, ...counts(map, c.id, null), replies: (c.replies || []).map((r) => ({ ...r, ...counts(map, r.id, null) })) })),
    notifications: notes,
    unread: notes.filter((n) => !n.read).length,
    summary: summarize(all),
  };
}

async function rateLimited(store, viewer, now) {
  const key = 'rl/' + viewer;
  const list = ((await store.get(key, { type: 'json' })) || []).filter((t) => now - t < 10 * 60 * 1000);
  if (list.length >= 5) return true;
  list.push(now);
  await store.setJSON(key, list);
  return false;
}
async function duplicate(store, viewer, text, now) {
  const key = 'dup/' + viewer + '/' + sha(text.toLowerCase()).slice(0, 20);
  const t = await store.get(key, { type: 'json' });
  if (t && now - t.at < 10 * 60 * 1000) return true;
  await store.setJSON(key, { at: now });
  return false;
}
async function addNotification(store, n) {
  const id = randomUUID();
  await store.setJSON('n/' + String(n.createdAt).padStart(14, '0') + '_' + id, { id, read: false, ...n });
}

/**
 * @param req     Request  (GET ?page=N  |  POST JSON {action,...})
 * @param ip      client IP — used only as a salted hash (one reaction per visitor, rate limit)
 * @param store   Netlify Blobs store (get/setJSON/delete/list)
 * @param notify  async (title, message, url) => void   (phone push)
 */
export async function handle(req, ip, store, notify) {
  const viewer = sha('bn-salt:' + (ip || 'unknown')).slice(0, 24);
  const url = new URL(req.url);
  if (req.method === 'GET') return json(200, await publicView(store, viewer, url.searchParams.get('page')));
  if (req.method !== 'POST') return json(405, { error: 'Method not allowed.' });

  let b;
  try { b = await req.json(); } catch { return json(400, { error: 'Invalid request.' }); }
  if (!b || typeof b !== 'object') return json(400, { error: 'Invalid request.' });
  if (b.website) return json(200, await publicView(store, viewer, 1)); // honeypot: bots get a silent no-op
  const owner = isOwner(b.ownerKey);
  const now = Date.now();
  const page = b.page || 1;

  const getComment = async (id) => (typeof id === 'string' && /^[0-9a-f-]{36}$/.test(id) ? store.get('c/' + id, { type: 'json' }) : null);
  const locate = async (id) => {
    if (typeof id !== 'string' || !/^[0-9a-f-]{36}$/.test(id)) return null;
    const direct = await getComment(id);
    if (direct) return { c: direct };
    for (const c of await allComments(store)) {
      const r = (c.replies || []).find((x) => x.id === id);
      if (r) return { c, r };
    }
    return null;
  };

  // Idempotency: the browser sends a unique id per submission; a repeated request is not stored twice.
  const clientId = typeof b.clientId === 'string' && /^[A-Za-z0-9-]{8,64}$/.test(b.clientId) ? b.clientId : null;
  if ((b.action === 'comment' || b.action === 'reply') && clientId && (await store.get('sub/' + clientId, { type: 'json' }))) {
    return json(200, { ...(await publicView(store, viewer, page)), duplicate: true });
  }

  switch (b.action) {
    case 'comment':
    case 'reply': {
      const isReply = b.action === 'reply';
      const text = clean(b.text, isReply ? 1000 : 1500);
      let name, mobile = '', email = '', rating = null;
      if (owner) {
        name = 'Burhan Nexus';
      } else {
        name = clean(b.name, 60);
        mobile = clean(b.mobile, 25);
        email = clean(b.email, 120);
        if (name.length < 2) return json(400, { error: 'Please enter your name.' });
        const ce = checkContact(mobile, email);
        if (ce) return json(400, { error: ce });
        if (!isReply && b.rating !== null && b.rating !== undefined && b.rating !== '' && b.rating !== 0) {
          rating = Number(b.rating);
          if (!(Number.isInteger(rating) && rating >= 1 && rating <= 5)) return json(400, { error: 'Rating must be from 1 to 5 stars.' });
        }
      }
      if (text.length < 2) return json(400, { error: isReply ? 'Please write a reply.' : 'Please write a comment.' });
      let parent = null;
      if (isReply) {
        parent = await getComment(b.parentId);
        if (!parent || parent.hidden) return json(404, { error: 'This comment is no longer available.' });
      }
      if (!owner) {
        if (await duplicate(store, viewer, (isReply ? b.parentId : '') + text, now)) return json(409, { error: 'You have already posted this. Please do not submit the same text twice.' });
        if (await rateLimited(store, viewer, now)) return json(429, { error: 'Too many submissions. Please try again in a few minutes.' });
      }
      const id = randomUUID();
      const contact = owner ? null : { mobile, email };
      if (isReply) {
        parent.replies = parent.replies || [];
        parent.replies.push({ id, name, text, createdAt: now, owner, hidden: false, contact });
        if (!owner) parent.read = false;
        await store.setJSON('c/' + parent.id, parent);
      } else {
        await store.setJSON('c/' + id, { id, name, rating, text, createdAt: now, owner, hidden: false, resolved: false, read: owner, contact, replies: [] });
      }
      if (clientId) await store.setJSON('sub/' + clientId, { at: now, id });
      if (!owner) {
        const preview = text.length > 120 ? text.slice(0, 117) + '…' : text;
        const commentId = isReply ? parent.id : id;
        await addNotification(store, { type: isReply ? 'reply' : (rating ? 'rating' : 'comment'), commentId, replyId: isReply ? id : null, name, rating, preview, createdAt: now });
        const stars = rating ? ' ' + '★'.repeat(rating) + '☆'.repeat(5 - rating) : '';
        await notify(isReply ? 'New reply on ' + parent.name + "'s comment" : 'New comment' + stars, name + ': ' + preview, SITE + '/admin/comments/#' + commentId);
      }
      return json(200, await publicView(store, viewer, page));
    }

    case 'react': {
      if (!['like', 'dislike', 'none'].includes(b.value)) return json(400, { error: 'Invalid reaction.' });
      const t = await locate(b.id);
      if (!t || t.c.hidden || (t.r && t.r.hidden)) return json(404, { error: 'This comment is no longer available.' });
      const prefix = 'r/' + b.id + '/' + viewer + '/';
      const { blobs } = await store.list({ prefix });
      await Promise.all(blobs.map((x) => store.delete(x.key)));
      if (b.value !== 'none') await store.setJSON(prefix + b.value, { at: now });
      return json(200, await publicView(store, viewer, page));
    }

    case 'checkOwner':
      return owner ? json(200, { ok: true }) : json(403, { error: 'Wrong owner key.' });
  }

  // ---------------- admin-only actions ----------------
  if (!owner) return json(403, { error: 'Not authorised.' });
  switch (b.action) {
    case 'adminList':
      return json(200, await adminView(store));
    case 'markRead': {
      const { blobs } = await store.list({ prefix: 'n/' });
      for (const x of blobs) {
        const n = await store.get(x.key, { type: 'json' });
        if (!n || n.read) continue;
        if (b.all || (Array.isArray(b.ids) && b.ids.includes(n.id)) || (b.commentId && n.commentId === b.commentId)) {
          n.read = true; await store.setJSON(x.key, n);
        }
      }
      // the related comments are no longer "new"
      const commentIds = new Set();
      if (b.commentId) commentIds.add(b.commentId);
      if (Array.isArray(b.ids)) for (const x of blobs) { const n = await store.get(x.key, { type: 'json' }); if (n && b.ids.includes(n.id)) commentIds.add(n.commentId); }
      for (const c of await allComments(store)) {
        if (!c.read && (b.all || commentIds.has(c.id))) { c.read = true; await store.setJSON('c/' + c.id, c); }
      }
      return json(200, await adminView(store));
    }
    case 'setStatus': {
      const t = await locate(b.id);
      if (!t) return json(404, { error: 'Not found.' });
      const target = t.r || t.c;
      if (typeof b.hidden === 'boolean') target.hidden = b.hidden;
      if (typeof b.resolved === 'boolean' && !t.r) t.c.resolved = b.resolved;
      await store.setJSON('c/' + t.c.id, t.c);
      return json(200, await adminView(store));
    }
    case 'delete': {
      const t = await locate(b.id);
      if (!t) return json(404, { error: 'Not found.' });
      const ids = t.r ? [t.r.id] : [t.c.id, ...(t.c.replies || []).map((r) => r.id)];
      if (t.r) { t.c.replies = t.c.replies.filter((x) => x.id !== t.r.id); await store.setJSON('c/' + t.c.id, t.c); }
      else await store.delete('c/' + t.c.id);
      for (const id of ids) {
        const { blobs } = await store.list({ prefix: 'r/' + id + '/' });
        await Promise.all(blobs.map((x) => store.delete(x.key)));
      }
      return json(200, await adminView(store));
    }
    default:
      return json(400, { error: 'Unknown action.' });
  }
}

/** One-time migration of the first version (single "data" document) to per-record keys. */
export async function migrateLegacy(store) {
  const d = await store.get('data', { type: 'json' });
  if (!d || !Array.isArray(d.comments)) return;
  for (const c of d.comments) {
    await store.setJSON('c/' + c.id, {
      id: c.id, name: c.name, rating: Number.isInteger(c.rating) ? c.rating : null, text: c.text, createdAt: c.createdAt,
      owner: !!c.owner, hidden: false, resolved: false, read: true, contact: null,
      replies: (c.replies || []).map((r) => ({ id: r.id, name: r.name, text: r.text, createdAt: r.createdAt, owner: !!r.owner, hidden: false, contact: null })),
    });
  }
  for (const [target, m] of Object.entries(d.reactions || {})) {
    for (const [visitor, v] of Object.entries(m)) await store.setJSON('r/' + target + '/' + visitor + '/' + v, { at: Date.now() });
  }
  await store.delete('data');
}

export async function ntfy(title, message, url) {
  try {
    await fetch('https://ntfy.sh/' + NTFY_TOPIC, {
      method: 'POST',
      headers: { Title: title.replace(/[^\x20-\x7E]/g, '*'), Click: url, Tags: 'speech_balloon', Priority: 'high' },
      body: message.slice(0, 1000),
    });
  } catch { /* a failed push must never block a comment */ }
}
