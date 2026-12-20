//
// All three helpers are pure: no `server-only`, no Prisma, no `next/headers`.
// The route handler imports the same file the server-only Prisma layer would;
// a future client or test can import it without dragging in a server secret.
//
// The shape choices:
//   • `agentId`     — `agt_<uuidv4>` so the brief's example is verbatim and
//                     matches the `agentId` token regex on the existing brand.
//   • `apiKey`      — `almoner_<64 hex>` (32 bytes of entropy from
//                     `node:crypto.randomBytes`); brand prefix mirrors the
//                     `agt_…` stripe so the platform's CLI/SDK can match on it.
//   • `apiKeyHash`  — `'sha256:' + sha256(plaintext) hex`; the prefix keeps the
//                     storage format explicit and forward-compatible. The
//                     first 8 chars of the bare sha256 hex are exposed to the
//                     client as `keyFingerprintShort` so the user can verify
//                     their saved key matches the row without seeing the
//                     plaintext after the one-time reveal.

import { createHash, randomBytes } from 'node:crypto';

const KEY_BYTES = 32; // 32 bytes → 64 hex chars
const AGENT_PREFIX = 'agt_';
const KEY_PREFIX = 'almoner_';
const KEY_PREFIX_PREVIEW = 'almoner_'; // brand string + first 4 hex chars
const HASH_PREFIX = 'sha256:';
const FINGERPRINT_LEN = 8;

/** Stable agent id of shape `agt_<uuidv4>` — uses Web Crypto for browser-safe UUIDs. */
export function mintAgentId(): string {
  const uuid = crypto.randomUUID();
  return `${AGENT_PREFIX}${uuid}`;
}

/** Brand-prefixed API key: `almoner_<64 hex chars>`. 32 bytes of entropy. */
export function mintApiKey(): string {
  const hex = randomBytes(KEY_BYTES).toString('hex');
  return `${KEY_PREFIX}${hex}`;
}

/** SHA-256 hex digest of the key, prefixed `sha256:`. Stored in the DB. */
export function hashApiKey(key: string): string {
  const digest = createHash('sha256').update(key).digest('hex');
  return `${HASH_PREFIX}${digest}`;
}

/**
 * Short fingerprint shown on the agent detail surface — first 8 chars of the
 * bare sha256 hex (no prefix). Lets the user sanity-check that the saved key
 * matches the row without leaking the plaintext or the full digest.
 */
export function fingerprintOf(apiKeyHash: string): string {
  const hex = apiKeyHash.startsWith(HASH_PREFIX)
    ? apiKeyHash.slice(HASH_PREFIX.length)
    : apiKeyHash;
  return hex.slice(0, FINGERPRINT_LEN);
}

/** Visible-prefix chunk of the key — `almoner_<first 4 hex chars>`. */
export function keyPrefixFor(apiKey: string): string {
  const body = apiKey.startsWith(KEY_PREFIX) ? apiKey.slice(KEY_PREFIX.length) : apiKey;
  return `${KEY_PREFIX_PREVIEW}${body.slice(0, 4)}`;
}
