// Calls the secret proof contract on the local devnet, with real zero-knowledge
// proofs. Deploy it first: `npx mnkit deploy secret-proof`.
//
//   npm run secret:local -- status
//   npm run secret:local -- register "my secret"
//   npm run secret:local -- prove "my secret"
//
// The secret and its salt are kept, encrypted, in .mnkit/private-state/local.
// Local only: the wallet and the store's password are throwaway, and a secret
// typed as an argument ends up in the shell's history.

import { fileURLToPath } from 'node:url';
import { WebSocket } from 'ws';
import pino from 'pino';
import { submitCallTx, type Ledger9ContractProviders } from '@midnightntwrk/midnight-js-contracts';
import type { EnvironmentConfiguration } from '@midnightntwrk/testkit-js';
import { MidnightWalletProvider, resolveWallet, syncWallet, waitForDust } from '@midnightntwrk/mnkit-wallet';
import {
  CompiledSecretProofContract,
  secretProofLedger,
  secretProofZkConfigPath,
  type SecretProofContract,
} from '../contract/index.js';
import { createSecretProofPrivateState, type SecretProofPrivateState } from '../contract/secret-proof-witnesses.js';
import { LOCAL_CONFIG as config } from '../src/config.js';
import { readDeployments } from '../src/deployments.js';
import { buildProviders, ledgerState } from '../src/providers.js';

// Required for GraphQL subscriptions in Node.js
// @ts-expect-error WebSocket global assignment for apollo
globalThis.WebSocket = WebSocket;

const REGISTERED_ID = 'SecretProofState';
// A guess gets its own entry, so a wrong one can't overwrite the real secret.
const ATTEMPT_ID = 'SecretProofAttempt';
const TIMEOUT_MS = 180_000;

const logger = pino({ level: process.env['LOG_LEVEL'] ?? 'warn', transport: { target: 'pino-pretty' } });

/** An error the user can act on: printed without a stack trace. */
class UsageError extends Error {}

async function main(): Promise<void> {
  const [command, text] = process.argv.slice(2);
  const known = command === 'status' || command === 'register' || command === 'prove';
  if (!known || (command !== 'status' && !text)) {
    throw new UsageError('Usage: npm run secret:local -- status | register "<secret>" | prove "<secret>"');
  }
  const contractAddress = readDeployments('local')?.contracts['secret-proof']?.address;
  if (!contractAddress) throw new UsageError('Not deployed yet. Run: npx mnkit deploy secret-proof');

  const envConfig: EnvironmentConfiguration = { walletNetworkId: config.networkId, ...config };
  const wallet = await MidnightWalletProvider.build(logger, envConfig, resolveWallet('local').secret);
  const providers = buildProviders(wallet, secretProofZkConfigPath, config, {
    dbName: fileURLToPath(new URL('../.mnkit/private-state/local', import.meta.url)),
    storeName: 'secret-proof-calls',
    password: 'Mnkit-Local-Deploy-Only!',
  });

  const readLedger = async () => {
    const state = await providers.publicDataProvider.queryContractState(contractAddress);
    if (!state) {
      throw new UsageError('The contract is not on this chain (was the network reset?). Run: npx mnkit deploy secret-proof');
    }
    return secretProofLedger(ledgerState(state));
  };
  const printLedger = async () => {
    const l = await readLedger();
    console.log(`Public ledger of ${contractAddress}`);
    console.log(`  registered: ${l.registered}`);
    console.log(`  commitment: ${Buffer.from(l.commitment).toString('hex')}`);
    console.log(`  proofCount: ${l.proofCount}`);
  };

  if (command === 'status') return printLedger();

  const { registered } = await readLedger();
  const store = providers.privateStateProvider.forContract(contractAddress);

  let privateStateId = REGISTERED_ID;
  if (command === 'register') {
    if (registered) throw new UsageError('Rejected: a secret is already registered.');
    await store.set(REGISTERED_ID, createSecretProofPrivateState(text!));
  } else {
    if (!registered) throw new UsageError('Rejected: no secret is registered.');
    const saved = (await store.get(REGISTERED_ID)) as SecretProofPrivateState | null;
    if (!saved) throw new UsageError("This machine doesn't have the registered secret's salt, so it can't prove it.");
    privateStateId = ATTEMPT_ID;
    await store.set(ATTEMPT_ID, createSecretProofPrivateState(text!, saved.salt));
  }

  await wallet.start();
  try {
    await syncWallet(logger, wallet.wallet, TIMEOUT_MS);
    await waitForDust(logger, wallet.wallet, 1, TIMEOUT_MS, config.indexer);
    console.log('Making the proof and sending the transaction...');
    const tx = await submitCallTx(providers as Ledger9ContractProviders<SecretProofContract>, {
      compiledContract: CompiledSecretProofContract,
      contractAddress,
      privateStateId,
      circuitId: command === 'register' ? 'register' : 'proveSecret',
    });
    console.log(`Accepted in block ${tx.public.blockHeight}, transaction ${tx.public.txHash}`);
  } catch (err) {
    // The circuit runs on this machine first, so a wrong secret stops here.
    if (String(err instanceof Error ? (err.stack ?? err) : err).includes('wrong secret')) {
      throw new UsageError('Rejected: wrong secret. No transaction was sent.');
    }
    throw err;
  } finally {
    if (privateStateId === ATTEMPT_ID) await store.remove(ATTEMPT_ID);
    await wallet.stop().catch((err: unknown) => logger.warn(`stop() failed: ${String(err)}`));
  }
  await printLedger();
}

main().then(
  () => process.exit(0),
  (err: unknown) => {
    console.error(err instanceof UsageError ? err.message : err);
    process.exit(1);
  },
);
