// Génère la paire de clés VAPID des notifications de messages. À lancer une seule fois :
//   node scripts/generate-vapid-keys.mjs
// Changer les clés plus tard oblige chaque navigateur à se réabonner (automatique à la visite suivante).
import { createECDH } from 'node:crypto';

const ecdh = createECDH('prime256v1');
ecdh.generateKeys();
console.log(`VAPID_PUBLIC_KEY=${ecdh.getPublicKey('base64url')}`);
console.log(`VAPID_PRIVATE_KEY=${Buffer.from(ecdh.getPrivateKey('hex').padStart(64, '0'), 'hex').toString('base64url')}`);
