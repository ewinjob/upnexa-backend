import crypto from 'node:crypto';

export function makeSlug(title) {
  const base = String(title)
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60);

  const suffix = crypto.randomBytes(3).toString('hex');
  return `${base || 'product'}-${suffix}`;
}
