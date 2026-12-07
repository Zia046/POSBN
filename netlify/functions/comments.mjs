import { getStore } from '@netlify/blobs';
import { handle, ntfy, migrateLegacy } from '../lib/comments-core.mjs';

let migrated = false;

export default async (req, context) => {
  const store = getStore({ name: 'site-comments', consistency: 'strong' });
  if (!migrated) { try { await migrateLegacy(store); } catch { /* retried next time */ } migrated = true; }
  return handle(req, context.ip, store, ntfy);
};

export const config = { path: '/api/comments' };
