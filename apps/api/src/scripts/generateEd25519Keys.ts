import { generateKeyPairSync } from 'node:crypto';

const { publicKey, privateKey } = generateKeyPairSync('ed25519', {
  publicKeyEncoding: { type: 'spki', format: 'der' },
  privateKeyEncoding: { type: 'pkcs8', format: 'der' },
});

const pubB64Url = Buffer.from(publicKey).toString('base64url');
const privB64Url = Buffer.from(privateKey).toString('base64url');

console.log('# Paste these lines into apps/api/.env for persistent Ed25519 QR ticket signing:');
console.log('ED25519_KEY_ID=naffs-k1');
console.log(`ED25519_PRIVATE_KEY=${privB64Url}`);
console.log(`ED25519_PUBLIC_KEY=${pubB64Url}`);
