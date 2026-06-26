import forge from 'node-forge';

import { logger } from '@core/utils';

/**
 * RSA password encryption — mirrors the Android util:
 *   RSA/ECB/OAEPWithSHA-256AndMGF1Padding  +  Base64 (no wrap).
 * Pure JS (node-forge) so there's no native dependency. Modules never import
 * node-forge directly — they use encryptRSA via @core/security.
 */
const PUBLIC_KEY_PEM = `-----BEGIN PUBLIC KEY-----
MIIBIjANBgkqhkiG9w0BAQEFAAOCAQ8AMIIBCgKCAQEAvSsVM48DpxsgrCU47Pcl
Ra2wJE1zqyOHo5EeLWRWLaITPRIvZgwL5pEQRRvFIsZ3eB69BrRGUbIO3SfqrkBj
3klag7jAJO7PmeoltXbvwWYWczZKZ/t+4zb3luid6Nl7ZF4rltHs0VQ7hQh6u8ql
MvDLV0zxY3O4ywa9R8zbe3HIiyhf/fnqoEhffiElrvP5ZHnPQy4bH7agmVGA7TSz
smJtvZTCVwYa+3daUNlteAK3Ozi08pBXDul83LSYtcGx+zWt7yrY/9DbGs30T6aw
qwRSB6AbPK2pIpXBXUEM8+lTn6om7PnY23SqSvEj9K1h2q6TtgEZbVOGSIXqZf6m
ZwIDAQAB
-----END PUBLIC KEY-----`;

let cachedKey: forge.pki.rsa.PublicKey | null = null;
const getKey = (): forge.pki.rsa.PublicKey => {
  if (!cachedKey) {
    cachedKey = forge.pki.publicKeyFromPem(PUBLIC_KEY_PEM) as forge.pki.rsa.PublicKey;
  }
  return cachedKey;
};

/** Encrypt a plaintext (e.g. a password) for the backend. Returns base64. */
export const encryptRSA = (plain: string): string => {
  // ⚠️ TEMP DEBUG — prints the PLAINTEXT (password / OTP) entering RSA to the Metro
  // terminal. Dev-only (logger.debug is a no-op in production), but it logs secrets,
  // so REMOVE this line once you're done debugging.
  logger.debug('[RSA] encrypt input:', JSON.stringify(plain), `(len ${plain.length})`);
  const encrypted = getKey().encrypt(forge.util.encodeUtf8(plain), 'RSA-OAEP', {
    md: forge.md.sha256.create(),
    mgf1: { md: forge.md.sha256.create() },
  });
  return forge.util.encode64(encrypted);
};
