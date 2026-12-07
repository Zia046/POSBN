import { getStore } from '@netlify/blobs';
import { handle, ntfy } from '../lib/comments-core.mjs';

export default async (req, context) => {
  const store = getStore({ name: 'site-comments', consistency: 'strong' });
  return handle(req, context.ip, store, ntfy);
};

export const config = { path: '/api/comments' };
