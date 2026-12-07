import { generateKeyPairSync } from 'node:crypto';

/**
 * Generates a fresh Ed25519 keypair encoded in base64url SPKI/PKCS8 DER format
 * for offline-verifiable event ticket QR signing.
 */
const { publicKey, privateKey } = generateKeyPairSync('ed25519', {
  publicKeyEncoding: { type: 'spki', format: 'der' },
  privateKeyEncoding: { type: 'pkcs8', format: 'der' },
});

const pubB64Url = Buffer.from(publicKey).toString('base64url');
const privB64Url = Buffer.from(privateKey).toString('base64url');

console.log('# Copy into apps/api/.env (keep PRIVATE key strictly server-side)');
console.log(`ED25519_KEY_ID=naffs-k1`);
console.log(`ED25519_PRIVATE_KEY=${privB64Url}`);
console.log(`ED25519_PUBLIC_KEY=${pubB64Url}`);
console.log('');
console.log('# Copy into apps/web/.env.local (safe to expose to Check-In PWA)');
console.log(`NEXT_PUBLIC_ED25519_KEY_ID=naffs-k1`);
console.log(`NEXT_PUBLIC_ED25519_PUBLIC_KEY=${pubB64Url}`);
