import {
  createPrivateKey,
  createPublicKey,
  generateKeyPairSync,
  sign as cryptoSign,
  verify as cryptoVerify,
  type KeyObject,
} from 'node:crypto';
import {
  encodeQrPayload,
  formatSignedQrToken,
  fromBase64Url,
  parseSignedQrToken,
  type QrTokenPayload,
} from '@naffs/shared';

export interface Ed25519Signer {
  keyId: string;
  publicKeyB64Url: string;
  signPayload(payload: Omit<QrTokenPayload, 'k' | 'i'> & { i?: number }): string;
  verifyToken(rawToken: string): { valid: true; payload: QrTokenPayload } | { valid: false; reason: string };
}

export function createEd25519Signer(config: {
  keyId: string;
  privateKeyB64Url?: string;
  publicKeyB64Url?: string;
}): Ed25519Signer {
  let privateKeyObj: KeyObject;
  let publicKeyObj: KeyObject;
  let resolvedPublicB64Url: string;

  if (config.privateKeyB64Url && config.publicKeyB64Url) {
    privateKeyObj = createPrivateKey({
      key: Buffer.from(config.privateKeyB64Url, 'base64url'),
      format: 'der',
      type: 'pkcs8',
    });
    publicKeyObj = createPublicKey({
      key: Buffer.from(config.publicKeyB64Url, 'base64url'),
      format: 'der',
      type: 'spki',
    });
    resolvedPublicB64Url = config.publicKeyB64Url;
  } else {
    const generated = generateKeyPairSync('ed25519', {
      publicKeyEncoding: { type: 'spki', format: 'der' },
      privateKeyEncoding: { type: 'pkcs8', format: 'der' },
    });
    privateKeyObj = createPrivateKey({ key: generated.privateKey, format: 'der', type: 'pkcs8' });
    publicKeyObj = createPublicKey({ key: generated.publicKey, format: 'der', type: 'spki' });
    resolvedPublicB64Url = Buffer.from(generated.publicKey).toString('base64url');
  }

  return {
    keyId: config.keyId,
    publicKeyB64Url: resolvedPublicB64Url,
    signPayload(input) {
      const fullPayload: QrTokenPayload = {
        e: input.e,
        t: input.t,
        c: input.c,
        k: config.keyId,
        i: input.i ?? Math.floor(Date.now() / 1000),
      };
      const { payloadB64Url, signingMessage } = encodeQrPayload(fullPayload);
      const signature = cryptoSign(null, Buffer.from(signingMessage, 'utf8'), privateKeyObj);
      return formatSignedQrToken(payloadB64Url, signature);
    },
    verifyToken(rawToken) {
      const parsed = parseSignedQrToken(rawToken);
      if (!parsed) {
        return { valid: false, reason: 'MALFORMED_TOKEN' };
      }
      if (parsed.payload.k !== config.keyId) {
        return { valid: false, reason: 'UNKNOWN_KEY_ID' };
      }

      try {
        const sigBytes = fromBase64Url(parsed.signatureB64Url);
        const ok = cryptoVerify(
          null,
          Buffer.from(parsed.signingMessage, 'utf8'),
          publicKeyObj,
          Buffer.from(sigBytes),
        );
        if (!ok) {
          return { valid: false, reason: 'INVALID_SIGNATURE' };
        }
        return { valid: true, payload: parsed.payload };
      } catch {
        return { valid: false, reason: 'VERIFICATION_ERROR' };
      }
    },
  };
}
