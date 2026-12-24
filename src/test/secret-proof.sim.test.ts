// In-memory tests for contract/secret-proof.compact: no network and no proofs.

import { describe, expect, it } from 'vitest';
import { Sim, assertNotInPublicState, expectRejects } from '@midnightntwrk/mnkit-sim';
import { Contract, ledger } from '../../contract/managed/secret-proof/contract/index.js';
import { createSecretProofPrivateState, secretProofWitnesses } from '../../contract/secret-proof-witnesses.js';

const OWNER = createSecretProofPrivateState('open sesame');

const deploy = () =>
  Sim.deploy({ contract: new Contract(secretProofWitnesses), ledger, privateState: OWNER });

const deployRegistered = async () => {
  const sim = await deploy();
  await sim.call('register');
  return sim;
};

describe('Secret proof (in memory)', () => {
  it('accepts a proof from someone who knows the secret', async () => {
    const sim = await deployRegistered();
    await sim.call('proveSecret');
    expect(sim.ledger().proofCount).toBe(1n);
  });

  it('rejects the wrong secret and leaves the ledger unchanged', async () => {
    const sim = await deployRegistered();
    sim.privateState = createSecretProofPrivateState('open barley', OWNER.salt);
    await expectRejects(() => sim.call('proveSecret'), 'wrong secret');
    expect(sim.ledger().proofCount).toBe(0n);
  });

  it('rejects the right secret with the wrong salt', async () => {
    const sim = await deployRegistered();
    sim.privateState = createSecretProofPrivateState('open sesame');
    await expectRejects(() => sim.call('proveSecret'), 'wrong secret');
  });

  it('rejects a proof before a secret is registered', async () => {
    const sim = await deploy();
    await expectRejects(() => sim.call('proveSecret'), 'no secret is registered');
  });

  it('does not let anyone replace the registered secret', async () => {
    const sim = await deployRegistered();
    const before = sim.ledger().commitment;
    sim.privateState = createSecretProofPrivateState('something else');
    await expectRejects(() => sim.call('register'), 'a secret is already registered');
    expect(sim.ledger().commitment).toEqual(before);
  });

  it('gives the same secret a different commitment under a different salt', async () => {
    const a = await deployRegistered();
    const b = await deploy();
    b.privateState = createSecretProofPrivateState('open sesame');
    await b.call('register');
    expect(b.ledger().commitment).not.toEqual(a.ledger().commitment);
  });

  it('keeps the secret and salt out of public state', async () => {
    const sim = await deployRegistered();
    await sim.call('proveSecret');
    const l = sim.ledger();
    expect(Object.keys(l).sort()).toEqual(['commitment', 'proofCount', 'registered']);
    assertNotInPublicState(l, {
      secret: OWNER.secret,
      salt: OWNER.salt,
      secretText: new TextEncoder().encode('open sesame'),
    });
  });
});
