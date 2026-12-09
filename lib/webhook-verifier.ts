export type HmacAlgorithm = 'sha1' | 'sha256' | 'sha512';

export type WebhookProvider = 'generic' | 'github' | 'stripe';

export type StripeVerificationResult = {
  signatureMatched: boolean;
  timestamp: number;
  ageSeconds: number;
  withinTolerance: boolean;
};

const WEB_CRYPTO_HASHES: Record<HmacAlgorithm, string> = {
  sha1: 'SHA-1',
  sha256: 'SHA-256',
  sha512: 'SHA-512',
};

const HEX_LENGTHS: Record<HmacAlgorithm, number> = {
  sha1: 40,
  sha256: 64,
  sha512: 128,
};

const DIGEST_BYTES: Record<HmacAlgorithm, number> = {
  sha1: 20,
  sha256: 32,
  sha512: 64,
};

/** Length of the padded Base64 form of each digest. */
const BASE64_LENGTHS: Record<HmacAlgorithm, number> = {
  sha1: 28,
  sha256: 44,
  sha512: 88,
};

const ALGORITHMS: HmacAlgorithm[] = ['sha1', 'sha256', 'sha512'];

const algorithmLabel = (algorithm: HmacAlgorithm) => `HMAC-${algorithm.toUpperCase()}`;

export const webCryptoHashName = (algorithm: HmacAlgorithm) =>
  WEB_CRYPTO_HASHES[algorithm];

const normalizeHexSignature = (signature: string, algorithm: HmacAlgorithm) => {
  const trimmed = signature.trim();
  const separator = trimmed.indexOf('=');
  const prefix = separator >= 0 ? trimmed.slice(0, separator).toLowerCase() : null;
  const hex = separator >= 0 ? trimmed.slice(separator + 1) : trimmed;

  if (prefix && prefix !== algorithm) {
    throw new Error(`Expected a ${algorithm}= signature prefix.`);
  }
  if (!/^[0-9a-f]+$/i.test(hex) || hex.length !== HEX_LENGTHS[algorithm]) {
    throw new Error(`Expected exactly ${HEX_LENGTHS[algorithm]} hexadecimal characters.`);
  }

  return hex.toLowerCase();
};

const hexToBytes = (hex: string) => {
  const bytes = new Uint8Array(hex.length / 2);
  for (let index = 0; index < hex.length; index += 2) {
    bytes[index / 2] = Number.parseInt(hex.slice(index, index + 2), 16);
  }
  return bytes;
};

const bytesToHex = (bytes: Uint8Array) =>
  Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('');

const bytesToBase64 = (bytes: Uint8Array) => {
  let binary = '';
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary);
};

/** Decodes standard or URL-safe Base64, with or without padding. Returns null when it is not Base64. */
const decodeBase64 = (text: string): Uint8Array | null => {
  const stripped = text.replace(/={1,2}$/, '');
  if (!/^[A-Za-z0-9+/_-]+$/.test(stripped) || stripped.length % 4 === 1) return null;

  const standard = stripped.replace(/-/g, '+').replace(/_/g, '/');
  try {
    const binary = atob(standard + '='.repeat((4 - (standard.length % 4)) % 4));
    const bytes = new Uint8Array(binary.length);
    for (let index = 0; index < binary.length; index += 1) bytes[index] = binary.charCodeAt(index);
    return bytes;
  } catch {
    return null;
  }
};

type DecodedDigest = {
  bytes: Uint8Array;
  /** The algorithm whose digest has this length. */
  algorithm: HmacAlgorithm;
  form: 'hex' | 'base64';
};

const algorithmForLength = (table: Record<HmacAlgorithm, number>, length: number) =>
  ALGORITHMS.find((algorithm) => table[algorithm] === length) ?? null;

const genericFormatMessage = (algorithm: HmacAlgorithm) =>
  `Expected exactly ${HEX_LENGTHS[algorithm]} hexadecimal characters or a ${BASE64_LENGTHS[algorithm]}-character Base64 digest for ${algorithmLabel(algorithm)}.`;

/** Removes an optional `sha256=` style prefix. Base64 padding is not mistaken for a prefix. */
const stripGenericPrefix = (signature: string, algorithm: HmacAlgorithm) => {
  const trimmed = signature.trim();
  const separator = trimmed.indexOf('=');
  if (separator < 0) return trimmed;

  const before = trimmed.slice(0, separator);
  const after = trimmed.slice(separator + 1);
  const knownPrefix = /^(sha1|sha256|sha512)$/i.test(before);
  if (!knownPrefix && /^=*$/.test(after)) return trimmed;

  if (before.toLowerCase() !== algorithm) {
    throw new Error(`Expected a ${algorithm}= signature prefix.`);
  }
  return after;
};

/**
 * Reads a hex or Base64/Base64url digest. Hex is judged first by the existing rule
 * (exactly 40, 64 or 128 characters); anything else must decode to 20, 32 or 64 bytes.
 */
const decodeGenericDigest = (signature: string, selected: HmacAlgorithm): DecodedDigest => {
  const body = stripGenericPrefix(signature, selected);

  if (/^[0-9a-f]+$/i.test(body)) {
    const algorithm = algorithmForLength(HEX_LENGTHS, body.length);
    if (algorithm) return { bytes: hexToBytes(body.toLowerCase()), algorithm, form: 'hex' };
  }

  const bytes = decodeBase64(body);
  const algorithm = bytes ? algorithmForLength(DIGEST_BYTES, bytes.length) : null;
  if (bytes && algorithm) return { bytes, algorithm, form: 'base64' };

  throw new Error(genericFormatMessage(selected));
};

/** Explains a digest that is well formed but belongs to a different algorithm. */
const algorithmMismatchMessage = (decoded: DecodedDigest, selected: HmacAlgorithm) =>
  decoded.algorithm === selected
    ? null
    : `${genericFormatMessage(selected)} This is the length of an ${algorithmLabel(decoded.algorithm)} digest.`;

async function importKey(secret: string, algorithm: HmacAlgorithm, usages: Array<'sign' | 'verify'>) {
  return globalThis.crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(secret),
    { name: 'HMAC', hash: { name: webCryptoHashName(algorithm) } },
    false,
    usages,
  );
}

async function verifyHmac(
  payload: string,
  secret: string,
  signature: BufferSource,
  algorithm: HmacAlgorithm,
) {
  const key = await importKey(secret, algorithm, ['verify']);
  return globalThis.crypto.subtle.verify('HMAC', key, signature, new TextEncoder().encode(payload));
}

/** HMAC of the payload under the secret, as lowercase hex and as padded standard Base64. */
export async function computeWebhookHmac(input: {
  payload: string;
  secret: string;
  algorithm: HmacAlgorithm;
}) {
  const key = await importKey(input.secret, input.algorithm, ['sign']);
  const digest = new Uint8Array(
    await globalThis.crypto.subtle.sign('HMAC', key, new TextEncoder().encode(input.payload)),
  );
  return { hex: bytesToHex(digest), base64: bytesToBase64(digest) };
}

/**
 * Browsers normalize pasted CRLF to LF in a textarea value. `crlf` converts every line break
 * back to CRLF (existing CRLF pairs are not doubled); `lf` returns the text as it is.
 */
export function applyLineEndings(payload: string, mode: 'lf' | 'crlf' = 'lf') {
  return mode === 'crlf' ? payload.replace(/\r?\n/g, '\r\n') : payload;
}

export async function verifyGenericWebhook(input: {
  payload: string;
  secret: string;
  signature: string;
  algorithm: HmacAlgorithm;
}) {
  const decoded = decodeGenericDigest(input.signature, input.algorithm);
  const mismatch = algorithmMismatchMessage(decoded, input.algorithm);
  if (mismatch) throw new Error(mismatch);

  return verifyHmac(
    input.payload,
    input.secret,
    new Uint8Array(decoded.bytes),
    input.algorithm,
  );
}

export async function verifyGitHubWebhook(input: {
  payload: string;
  secret: string;
  signatureHeader: string;
}) {
  if (!input.signatureHeader.trim().toLowerCase().startsWith('sha256=')) {
    throw new Error('GitHub verification requires the complete sha256= X-Hub-Signature-256 value.');
  }

  const signatureHex = normalizeHexSignature(input.signatureHeader, 'sha256');
  return verifyHmac(input.payload, input.secret, hexToBytes(signatureHex), 'sha256');
}

const parseStripeHeader = (signatureHeader: string) => {
  const values = signatureHeader.split(',').reduce<Record<string, string[]>>((result, part) => {
    const separator = part.indexOf('=');
    if (separator < 1) return result;

    const key = part.slice(0, separator).trim();
    const value = part.slice(separator + 1).trim();
    if (!key || !value) return result;
    result[key] = [...(result[key] ?? []), value];
    return result;
  }, {});

  const timestampText = values.t?.[0];
  const timestamp = timestampText && /^\d+$/.test(timestampText)
    ? Number.parseInt(timestampText, 10)
    : Number.NaN;
  const signatures = values.v1 ?? [];

  if (!Number.isSafeInteger(timestamp) || timestamp <= 0) {
    throw new Error('Stripe-Signature must include one valid t= Unix timestamp.');
  }
  if (signatures.length === 0) {
    throw new Error('Stripe-Signature must include at least one v1= signature.');
  }

  return { timestamp, signatures };
};

export async function verifyStripeWebhook(input: {
  payload: string;
  secret: string;
  signatureHeader: string;
  toleranceSeconds?: number;
  nowSeconds?: number;
}): Promise<StripeVerificationResult> {
  const toleranceSeconds = input.toleranceSeconds ?? 300;
  if (!Number.isFinite(toleranceSeconds) || toleranceSeconds <= 0) {
    throw new Error('Stripe timestamp tolerance must be greater than zero seconds.');
  }

  const { timestamp, signatures } = parseStripeHeader(input.signatureHeader);
  const signedPayload = `${timestamp}.${input.payload}`;
  let signatureMatched = false;

  for (const signature of signatures) {
    try {
      const signatureHex = normalizeHexSignature(signature, 'sha256');
      if (await verifyHmac(signedPayload, input.secret, hexToBytes(signatureHex), 'sha256')) {
        signatureMatched = true;
        break;
      }
    } catch {
      // A malformed v1 value does not prevent checking another signature during secret rotation.
    }
  }

  const nowSeconds = input.nowSeconds ?? Math.floor(Date.now() / 1000);
  const ageSeconds = nowSeconds - timestamp;

  return {
    signatureMatched,
    timestamp,
    ageSeconds,
    withinTolerance: Math.abs(ageSeconds) <= toleranceSeconds,
  };
}

/** Alternative byte sequences a body may have had when the sender signed it. */
export function webhookBodyVariants(payload: string): Array<{ label: string; payload: string }> {
  const variants: Array<{ label: string; payload: string }> = [];
  const add = (label: string, candidate: string) => {
    if (candidate !== payload && !variants.some((variant) => variant.payload === candidate)) {
      variants.push({ label, payload: candidate });
    }
  };

  if (/\r?\n$/.test(payload)) add('without the trailing newline', payload.replace(/\r?\n$/, ''));
  else add('with a trailing newline added', `${payload}\n`);

  if (payload.includes('\r\n')) {
    add('with CRLF line endings converted to LF', payload.replace(/\r\n/g, '\n'));
  } else if (payload.includes('\n')) {
    add('with LF line endings converted to CRLF', payload.replace(/\n/g, '\r\n'));
  }

  if (payload.startsWith('﻿')) add('without the leading byte order mark', payload.slice(1));

  try {
    const parsed: unknown = JSON.parse(payload.replace(/^﻿/, ''));
    add('re-serialized as minified JSON', JSON.stringify(parsed));
    add('re-serialized as 2-space pretty-printed JSON', JSON.stringify(parsed, null, 2));
  } catch {
    // Not JSON: only the whitespace variants apply.
  }

  return variants;
}

export type WebhookDiagnosis = {
  provider: WebhookProvider;
  /** True when the pasted signature already matches the body exactly as given. */
  matched: boolean;
  /** Set when the pasted signature (or Stripe header) could not be read; nothing is thrown. */
  signatureError?: string;
  /**
   * What this body and secret actually sign to. generic: hex + base64; github: header;
   * stripe: timestamp + v1. Absent when it cannot be computed (empty secret, no valid Stripe t=).
   */
  computed?: {
    hex?: string;
    base64?: string;
    header?: string;
    v1?: string;
    timestamp?: number;
  };
  /** Labels of body variants whose signature equals the pasted one. */
  matchingVariants: string[];
  notes: string[];
  /** Generic only: the algorithm whose digest length the pasted value has, when it is not the selected one. */
  otherAlgorithm?: HmacAlgorithm;
};

export async function diagnoseWebhookMismatch(input: {
  provider: WebhookProvider;
  payload: string;
  secret: string;
  signature: string;
  algorithm?: HmacAlgorithm;
}): Promise<WebhookDiagnosis> {
  const { provider, payload, secret, signature } = input;
  const selected: HmacAlgorithm = provider === 'generic' ? (input.algorithm ?? 'sha256') : 'sha256';
  const result: WebhookDiagnosis = { provider, matched: false, matchingVariants: [], notes: [] };

  if (!secret) {
    result.notes.push('The secret is empty, so nothing can be computed.');
    return result;
  }

  // What the pasted signature says, as lowercase hex digests to compare against.
  let digests: string[] = [];
  let compareAlgorithm: HmacAlgorithm | null = selected;
  let signedPrefix = '';
  let timestamp: number | undefined;

  try {
    if (provider === 'generic') {
      const decoded = decodeGenericDigest(signature, selected);
      digests = [bytesToHex(decoded.bytes)];
      const mismatch = algorithmMismatchMessage(decoded, selected);
      if (mismatch) {
        result.signatureError = mismatch;
        result.otherAlgorithm = decoded.algorithm;
        compareAlgorithm = null;
      }
    } else if (provider === 'github') {
      if (!signature.trim().toLowerCase().startsWith('sha256=')) {
        throw new Error('GitHub verification requires the complete sha256= X-Hub-Signature-256 value.');
      }
      digests = [normalizeHexSignature(signature, 'sha256')];
    } else {
      const header = parseStripeHeader(signature);
      timestamp = header.timestamp;
      signedPrefix = `${header.timestamp}.`;
      for (const value of header.signatures) {
        try {
          digests.push(normalizeHexSignature(value, 'sha256'));
        } catch {
          // Malformed v1 values are skipped, as the verifier does.
        }
      }
      if (digests.length === 0) {
        result.notes.push('None of the v1 values in the header is a 64-character hexadecimal digest.');
      }
    }
  } catch (error) {
    result.signatureError = error instanceof Error ? error.message : 'The signature could not be read.';
    compareAlgorithm = null;
  }

  const signedHex = async (candidate: string, candidateSecret: string, algorithm: HmacAlgorithm) =>
    (await computeWebhookHmac({ payload: `${signedPrefix}${candidate}`, secret: candidateSecret, algorithm })).hex;
  const matchesWith = async (candidate: string, candidateSecret: string, algorithm: HmacAlgorithm | null) =>
    algorithm !== null && digests.includes(await signedHex(candidate, candidateSecret, algorithm));

  if (provider === 'stripe' && timestamp === undefined) {
    return result;
  }

  const computed = await computeWebhookHmac({ payload: `${signedPrefix}${payload}`, secret, algorithm: selected });
  if (provider === 'generic') result.computed = { hex: computed.hex, base64: computed.base64 };
  else if (provider === 'github') result.computed = { header: `sha256=${computed.hex}` };
  else result.computed = { v1: computed.hex, timestamp };

  if (compareAlgorithm !== null && digests.includes(computed.hex)) {
    result.matched = true;
    return result;
  }

  for (const variant of webhookBodyVariants(payload)) {
    if (await matchesWith(variant.payload, secret, compareAlgorithm)) result.matchingVariants.push(variant.label);
  }

  if (secret !== secret.trim()) {
    result.notes.push(
      (await matchesWith(payload, secret.trim(), compareAlgorithm))
        ? 'The secret has leading or trailing whitespace or a newline, and the signature matches once it is trimmed. Remove the extra characters.'
        : 'The secret has leading or trailing whitespace or a newline, which is a common cause of mismatches. Trimming it does not make this signature match.',
    );
  }

  if (secret.length >= 2 && /^(["'])[\s\S]*\1$/.test(secret)) {
    result.notes.push(
      (await matchesWith(payload, secret.slice(1, -1), compareAlgorithm))
        ? 'The secret is wrapped in quote characters, and the signature matches without them. Check whether the quotes are part of the secret.'
        : 'The secret is wrapped in quote characters. Check that they are not part of the secret.',
    );
  }

  if (provider === 'stripe') {
    const bare = secret.trim();
    if (/^(sk|rk|pk)_/.test(bare)) {
      result.notes.push('The secret looks like a Stripe API key. Webhook signing secrets start with whsec_.');
    } else if (!bare.startsWith('whsec_')) {
      result.notes.push('The secret does not start with whsec_, which Stripe webhook signing secrets do.');
    }
  }

  if (provider === 'generic' && result.otherAlgorithm) {
    const other = result.otherAlgorithm;
    if (await matchesWith(payload, secret, other)) {
      result.notes.push(
        `The digest matches when ${algorithmLabel(other)} is selected instead of ${algorithmLabel(selected)}.`,
      );
    }
    for (const variant of webhookBodyVariants(payload)) {
      if (await matchesWith(variant.payload, secret, other)) {
        result.notes.push(
          `With ${algorithmLabel(other)} selected, the digest matches if the body is ${variant.label}.`,
        );
      }
    }
  }

  return result;
}
