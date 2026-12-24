// This file is part of example-hello-world.
// Copyright (C) Midnight Foundation
// SPDX-License-Identifier: Apache-2.0
// Licensed under the Apache License, Version 2.0 (the "License");
// You may not use this file except in compliance with the License.
// You may obtain a copy of the License at
//
// https://www.apache.org/licenses/LICENSE-2.0
//
// Unless required by applicable law or agreed to in writing, software
// distributed under the License is distributed on an "AS IS" BASIS,
// WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
// See the License for the specific language governing permissions and
// limitations under the License.

// In-memory tests: the compiled contract runs with compact-runtime, with no
// network and no proofs. `npm run compile:fast && npm run test:sim` runs them in
// seconds; put contract logic, every guard and the privacy invariants here,
// and keep the devnet suite (hello-world.test.ts) for the end-to-end flow.
// `npx mnkit derive` fills the @generated-stub
// regions from the compiled contract; once you edit a region it is left alone.

import { describe, expect, it } from 'vitest';
import { Sim, assertNotInPublicState, expectRejects } from '@midnightntwrk/mnkit-sim';
import { Contract, ledger } from '../../contract/managed/hello-world/contract/index.js';
// @generated-stub begin coin-imports sha=e3b0c44298fc
// @generated-stub end coin-imports

// The deployer's coin public key (hex). The constructor runs as this key, and
// so does every call until sim.as(otherKey): a constructor that records its
// caller as the owner records this.
const DEPLOYER_COIN_PK = '01'.repeat(32);

const deploy = () =>
  Sim.deploy({
    contract: new Contract({}),
    ledger,
    coinPublicKey: DEPLOYER_COIN_PK,
    // @generated-stub begin private-state sha=6609798a0fa5
    privateState: {},
    // @generated-stub end private-state
    // @generated-stub begin constructor-args sha=e3b0c44298fc
    // @generated-stub end constructor-args
  });

// Everything above is generated boilerplate. Your tests begin here.
//
//   await sim.call('circuit', ...args)  one transaction; resolves to { result, ledger }
//   sim.as(coinPublicKeyHex)            later calls come from another wallet
//   sim.privateState = ...              swap the private state (another user)
//   await expectRejects(() => sim.call(...), 'assert message')   every guard
//
// deploy() and call() are async (compact-runtime 0.20+), so tests are too.

describe('Hello World (in memory)', () => {
  it('deploys', async () => {
    expect((await deploy()).ledger()).toBeDefined();
  });

  // @generated-stub begin circuits sha=e3b0c44298fc
  it('storeMessage stores the message in the public ledger', async () => {
    const sim = await deploy();
    await sim.call('storeMessage', 'Hello, Midnight!');
    expect(sim.ledger().message).toBe('Hello, Midnight!');
  });
  // @generated-stub end circuits

  // @generated-stub begin privacy sha=24541e7f400e
  // SPEC.md → Privacy invariants: one entry per "never on chain" line.
  it('keeps secrets out of public state', async () => {
    const l = (await deploy()).ledger();
    expect(Object.keys(l).sort()).toEqual(['message']);
    assertNotInPublicState(l, {
      // TODO: secretName: bytes,
    });
  });
  // @generated-stub end privacy
});
