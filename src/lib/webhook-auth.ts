import { timingSafeEqual } from "node:crypto";

/**
 * Webhook authorisation. Fails CLOSED: with no secret configured there is no
 * way to tell a real delivery from anyone who found the URL, so nothing is
 * accepted. The previous `if (secret && ...)` skipped the check entirely when
 * the variable was unset, which is the default, leaving a public write open.
 */
export function webhookAuthorized(
  secret: string | undefined,
  presented: string | null,
): boolean {
  if (!secret || !presented) return false;
  const a = Buffer.from(secret);
  const b = Buffer.from(presented);
  // timingSafeEqual throws on length mismatch, which itself leaks length.
  if (a.length !== b.length) return false;
  return timingSafeEqual(a, b);
}
