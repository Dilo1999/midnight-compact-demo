// The private side of contract/secret-proof.compact: what the user keeps, and
// the witnesses that hand it to the circuits.

import { createHash, randomBytes } from 'node:crypto';
import type { Witnesses } from './managed/secret-proof/contract/index.js';

export type SecretProofPrivateState = {
  readonly secret: Uint8Array;
  readonly salt: Uint8Array;
};

/** `secretText` can be any length: the contract takes its 32-byte SHA-256 hash. */
export const createSecretProofPrivateState = (
  secretText: string,
  salt: Uint8Array = new Uint8Array(randomBytes(32)),
): SecretProofPrivateState => ({
  secret: new Uint8Array(createHash('sha256').update(secretText, 'utf8').digest()),
  salt,
});

export const secretProofWitnesses: Witnesses<SecretProofPrivateState> = {
  secret: ({ privateState }) => [privateState, privateState.secret],
  salt: ({ privateState }) => [privateState, privateState.salt],
};
