import { fromBase64Url, parseSignedQrToken, type QrTokenPayload } from '@naffs/shared';

export type OfflineQrVerifyResult =
  | { valid: true; payload: QrTokenPayload; verifier: 'webcrypto' | 'noble' }
  | {
      valid: false;
      code:
        | 'MALFORMED_TOKEN'
        | 'UNKNOWN_KEY_ID'
        | 'WRONG_EVENT'
        | 'INVALID_SIGNATURE'
        | 'VERIFICATION_ERROR';
      message: string;
      payload?: QrTokenPayload;
    };

const webCryptoKeyCache = new Map<string, CryptoKey>();
const textEncoder = new TextEncoder();

async function verifyWithWebCrypto(
  publicKeyB64Url: string,
  sigBytes: Uint8Array,
  msgBytes: Uint8Array,
): Promise<boolean | 'unsupported'> {
  if (typeof globalThis.crypto === 'undefined' || !globalThis.crypto.subtle) {
    return 'unsupported';
  }
  try {
    let key = webCryptoKeyCache.get(publicKeyB64Url);
    if (!key) {
      const spkiBytes = fromBase64Url(publicKeyB64Url);
      const spkiBuf = new Uint8Array(spkiBytes).buffer as ArrayBuffer;
      key = await globalThis.crypto.subtle.importKey(
        'spki',
        spkiBuf,
        { name: 'Ed25519' },
        false,
        ['verify'],
      );
      webCryptoKeyCache.set(publicKeyB64Url, key);
    }
    const sigBuf = new Uint8Array(sigBytes).buffer as ArrayBuffer;
    const msgBuf = new Uint8Array(msgBytes).buffer as ArrayBuffer;
    return await globalThis.crypto.subtle.verify({ name: 'Ed25519' }, key, sigBuf, msgBuf);
  } catch (err) {
    if (err instanceof DOMException && err.name === 'NotSupportedError') {
      return 'unsupported';
    }
    if (err instanceof Error && /not supported|unrecognized|ed25519/i.test(err.message)) {
      return 'unsupported';
    }
    return false;
  }
}

async function verifyWithNoble(
  publicKeyB64Url: string,
  sigBytes: Uint8Array,
  msgBytes: Uint8Array,
): Promise<boolean> {
  const spkiBytes = fromBase64Url(publicKeyB64Url);
  // Ed25519 SPKI DER is 44 bytes: 12-byte ASN.1 header + 32-byte raw public key
  const rawPublicKey = spkiBytes.length === 44 ? spkiBytes.slice(12) : spkiBytes.slice(-32);
  const noble = await import('@noble/ed25519');
  return noble.verifyAsync(sigBytes, msgBytes, rawPublicKey);
}

/**
 * Verifies a compact NAFFS1.<payload>.<sig> QR token completely offline.
 * Uses native WebCrypto Ed25519 first and transparently falls back to @noble/ed25519
 * on older mobile browsers that do not implement WebCrypto Ed25519.
 */
export async function verifyQrTokenOffline(
  rawToken: string,
  config: {
    keyId: string;
    publicKeyB64Url: string;
    expectedEventShortCodeNormalized: string;
  },
): Promise<OfflineQrVerifyResult> {
  const parsed = parseSignedQrToken(rawToken);
  if (!parsed) {
    return {
      valid: false,
      code: 'MALFORMED_TOKEN',
      message: 'QR code is not a valid NaFFS pass format.',
    };
  }

  if (parsed.payload.k !== config.keyId) {
    return {
      valid: false,
      code: 'UNKNOWN_KEY_ID',
      message: `Pass was signed with key "${parsed.payload.k}", expected "${config.keyId}". Re-sync roster.`,
      payload: parsed.payload,
    };
  }

  if (
    parsed.payload.e.toUpperCase() !== config.expectedEventShortCodeNormalized.toUpperCase()
  ) {
    return {
      valid: false,
      code: 'WRONG_EVENT',
      message: `This pass belongs to event "${parsed.payload.e}", not the currently active event.`,
      payload: parsed.payload,
    };
  }

  try {
    const sigBytes = fromBase64Url(parsed.signatureB64Url);
    const msgBytes = textEncoder.encode(parsed.signingMessage);

    const wcResult = await verifyWithWebCrypto(config.publicKeyB64Url, sigBytes, msgBytes);
    if (wcResult === true) {
      return { valid: true, payload: parsed.payload, verifier: 'webcrypto' };
    }
    if (wcResult === false) {
      return {
        valid: false,
        code: 'INVALID_SIGNATURE',
        message: 'Invalid or tampered QR signature — do not admit.',
        payload: parsed.payload,
      };
    }

    // Fallback for older browsers without WebCrypto Ed25519
    const nobleOk = await verifyWithNoble(config.publicKeyB64Url, sigBytes, msgBytes);
    if (!nobleOk) {
      return {
        valid: false,
        code: 'INVALID_SIGNATURE',
        message: 'Invalid or tampered QR signature — do not admit.',
        payload: parsed.payload,
      };
    }
    return { valid: true, payload: parsed.payload, verifier: 'noble' };
  } catch {
    return {
      valid: false,
      code: 'VERIFICATION_ERROR',
      message: 'Could not verify QR signature on this device.',
      payload: parsed.payload,
    };
  }
}
