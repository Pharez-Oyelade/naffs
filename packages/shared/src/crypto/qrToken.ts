/**
 * Cross-runtime (Node + Browser PWA) compact Ed25519 QR token encoder/parser.
 * Format: NAFFS1.<payload_b64url>.<sig_b64url>
 * Encodes zero PII — only ticket verification identifiers.
 */
export const QR_TOKEN_PREFIX = 'NAFFS1';

export interface QrTokenPayload {
  /** Event Mongo ObjectId hex or short identifier */
  e: string;
  /** Unique human-readable ticket number (e.g. NAF-2026-000142) */
  t: string;
  /** Ticket category identifier */
  c: string;
  /** Key version id for key rotation (e.g. naffs-k1) */
  k: string;
  /** Unix epoch seconds when ticket was issued */
  i: number;
}

export interface ParsedQrToken {
  prefix: typeof QR_TOKEN_PREFIX;
  payloadB64Url: string;
  signatureB64Url: string;
  /** Canonical ASCII bytes signed by Ed25519: `${QR_TOKEN_PREFIX}.${payloadB64Url}` */
  signingMessage: string;
  payload: QrTokenPayload;
}

const textEncoder = new TextEncoder();
const textDecoder = new TextDecoder();

export function toBase64Url(bytes: Uint8Array): string {
  let binary = '';
  for (const byte of bytes) {
    binary += String.fromCharCode(byte);
  }
  const base64 = btoa(binary);
  return base64.replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

export function fromBase64Url(b64url: string): Uint8Array {
  if (!/^[A-Za-z0-9_-]+$/.test(b64url)) {
    throw new Error('Invalid base64url encoding');
  }
  const padded = b64url.replace(/-/g, '+').replace(/_/g, '/');
  const padLen = (4 - (padded.length % 4)) % 4;
  const binary = atob(padded + '='.repeat(padLen));
  const out = new Uint8Array(binary.length);
  for (let idx = 0; idx < binary.length; idx++) {
    out[idx] = binary.charCodeAt(idx);
  }
  return out;
}

export function encodeQrPayload(payload: QrTokenPayload): {
  payloadB64Url: string;
  signingMessage: string;
} {
  const json = JSON.stringify({
    e: payload.e,
    t: payload.t,
    c: payload.c,
    k: payload.k,
    i: payload.i,
  });
  const payloadB64Url = toBase64Url(textEncoder.encode(json));
  return {
    payloadB64Url,
    signingMessage: `${QR_TOKEN_PREFIX}.${payloadB64Url}`,
  };
}

export function formatSignedQrToken(
  payloadB64Url: string,
  signatureBytes: Uint8Array,
): string {
  return `${QR_TOKEN_PREFIX}.${payloadB64Url}.${toBase64Url(signatureBytes)}`;
}

export function parseSignedQrToken(rawToken: string): ParsedQrToken | null {
  const trimmed = rawToken.trim();
  const parts = trimmed.split('.');
  if (parts.length !== 3) {
    return null;
  }

  const [prefix, payloadB64Url, signatureB64Url] = parts;
  if (
    prefix !== QR_TOKEN_PREFIX ||
    !payloadB64Url ||
    !signatureB64Url ||
    !/^[A-Za-z0-9_-]+$/.test(signatureB64Url)
  ) {
    return null;
  }

  try {
    const rawJson = textDecoder.decode(fromBase64Url(payloadB64Url));
    const parsed = JSON.parse(rawJson) as Partial<QrTokenPayload>;
    if (
      typeof parsed.e !== 'string' ||
      typeof parsed.t !== 'string' ||
      typeof parsed.c !== 'string' ||
      typeof parsed.k !== 'string' ||
      typeof parsed.i !== 'number' ||
      !Number.isFinite(parsed.i)
    ) {
      return null;
    }

    return {
      prefix: QR_TOKEN_PREFIX,
      payloadB64Url,
      signatureB64Url,
      signingMessage: `${QR_TOKEN_PREFIX}.${payloadB64Url}`,
      payload: {
        e: parsed.e,
        t: parsed.t,
        c: parsed.c,
        k: parsed.k,
        i: parsed.i,
      },
    };
  } catch {
    return null;
  }
}
