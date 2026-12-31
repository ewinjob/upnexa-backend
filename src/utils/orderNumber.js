import crypto from 'node:crypto';

export function makeOrderNumber() {
  const timePart = Date.now().toString(36).toUpperCase();
  const randomPart = crypto.randomInt(100, 1000);
  return `UPN-${timePart}-${randomPart}`;
}
