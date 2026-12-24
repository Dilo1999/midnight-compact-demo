// `npm run demo`: browser pages for the contracts, run as in-memory
// simulations. No Docker, node, wallet, proofs or tokens. Everyone who opens a
// page shares its simulated contract, and stopping the server discards it.
//
// In a real app the secret would never leave the user's machine. Here this
// server plays that machine: it holds the private state and runs the circuits.

import { readFileSync } from 'node:fs';
import { createServer, type IncomingMessage, type ServerResponse } from 'node:http';
import { Sim } from '@midnightntwrk/mnkit-sim';
import * as helloWorld from '../contract/managed/hello-world/contract/index.js';
import * as secretProof from '../contract/managed/secret-proof/contract/index.js';
import { createSecretProofPrivateState, secretProofWitnesses } from '../contract/secret-proof-witnesses.js';

const PORT = Number(process.env['PORT'] ?? 5180);
const MAX_BODY_BYTES = 10_000;

/** An error whose message is meant for the page. */
class RequestError extends Error {
  constructor(readonly status: number, message: string) {
    super(message);
  }
}

const readPage = (file: string) => readFileSync(new URL(file, import.meta.url), 'utf8');
const pages: Record<string, string> = {
  '/': readPage('./demo.html'),
  '/secret': readPage('./secret.html'),
};

// Hello World
const hello = await Sim.deploy({
  contract: new helloWorld.Contract({}),
  ledger: helloWorld.ledger,
  privateState: {},
});
let calls = 0;
const helloState = () => ({ message: hello.ledger().message, calls });

// Secret proof
const deploySecretProof = () =>
  Sim.deploy({
    contract: new secretProof.Contract(secretProofWitnesses),
    ledger: secretProof.ledger,
    privateState: createSecretProofPrivateState(''),
  });
let secret = await deploySecretProof();
const secretState = () => {
  const { registered, commitment, proofCount } = secret.ledger();
  return { registered, commitment: Buffer.from(commitment).toString('hex'), proofCount: String(proofCount) };
};

const readText = async (req: IncomingMessage, field: string, missing: string): Promise<string> => {
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const chunk of req as AsyncIterable<Buffer>) {
    size += chunk.length;
    if (size <= MAX_BODY_BYTES) chunks.push(chunk);
  }
  if (size > MAX_BODY_BYTES) throw new RequestError(413, 'That text is too long.');
  let value: unknown;
  try {
    value = (JSON.parse(Buffer.concat(chunks).toString('utf8')) as Record<string, unknown> | null)?.[field];
  } catch {
    // Not JSON: reported as missing below.
  }
  if (typeof value !== 'string' || value === '') throw new RequestError(400, missing);
  return value;
};

// Changes run one at a time, as each starts from the state the last one left.
let queue: Promise<unknown> = Promise.resolve();
const inTurn = <T>(change: () => Promise<T>): Promise<T> => {
  const run = queue.then(change);
  queue = run.catch(() => undefined);
  return run;
};

/** Shows a contract's own assert messages on the page; other errors are bugs. */
const guarded = async (call: () => Promise<unknown>, messages: Record<string, string>) => {
  try {
    await call();
  } catch (err) {
    const known = Object.keys(messages).find((m) => err instanceof Error && err.message.includes(m));
    if (!known) throw err;
    throw new RequestError(409, messages[known]!);
  }
};

const api: Record<string, (req: IncomingMessage) => unknown> = {
  'GET /api/ledger': helloState,
  'POST /api/store-message': async (req) => {
    const message = await readText(req, 'message', 'Type a message first.');
    return inTurn(async () => {
      await hello.call('storeMessage', message);
      calls += 1;
      return helloState();
    });
  },
  'GET /api/secret/ledger': secretState,
  'POST /api/secret/register': async (req) => {
    const text = await readText(req, 'secret', 'Type a secret first.');
    return inTurn(async () => {
      const previous = secret.privateState;
      secret.privateState = createSecretProofPrivateState(text);
      try {
        await guarded(() => secret.call('register'), {
          'already registered': 'Rejected: a secret is already registered. Reload the page.',
        });
      } catch (err) {
        secret.privateState = previous; // keep the registered secret's salt
        throw err;
      }
      return secretState();
    });
  },
  'POST /api/secret/prove': async (req) => {
    const text = await readText(req, 'secret', 'Type a secret first.');
    return inTurn(async () => {
      secret.privateState = createSecretProofPrivateState(text, secret.privateState.salt);
      await guarded(() => secret.call('proveSecret'), {
        'wrong secret': 'Rejected: wrong secret. The ledger did not change.',
        'no secret is registered': 'Rejected: no secret is registered. Reload the page.',
      });
      return secretState();
    });
  },
  'POST /api/secret/reset': () =>
    inTurn(async () => {
      secret = await deploySecretProof();
      return secretState();
    }),
};

const send = (res: ServerResponse, status: number, type: string, body: string) => {
  res.writeHead(status, { 'content-type': `${type}; charset=utf-8`, 'cache-control': 'no-store' });
  res.end(body);
};
const sendJson = (res: ServerResponse, status: number, body: unknown) =>
  send(res, status, 'application/json', JSON.stringify(body));

const handle = async (req: IncomingMessage, res: ServerResponse) => {
  const path = req.url?.split('?')[0] ?? '/';
  const page = req.method === 'GET' ? pages[path] : undefined;
  if (page !== undefined) return send(res, 200, 'text/html', page);
  const route = api[`${req.method} ${path}`];
  if (!route) throw new RequestError(404, 'Not found.');
  sendJson(res, 200, await route(req));
};

const server = createServer((req, res) => {
  handle(req, res).catch((err: unknown) => {
    if (err instanceof RequestError) return sendJson(res, err.status, { error: err.message });
    console.error(err);
    if (!res.headersSent) sendJson(res, 500, { error: 'The simulation failed. See the terminal.' });
  });
});

server.on('error', (err: NodeJS.ErrnoException) => {
  console.error(
    err.code === 'EADDRINUSE' ? `Port ${PORT} is in use. Try: PORT=${PORT + 1} npm run demo` : err,
  );
  process.exit(1);
});

server.listen(PORT, '127.0.0.1', () => {
  console.log(`In-memory simulation ready: http://localhost:${PORT}  (Ctrl+C stops it)`);
  console.log(`Secret proof demo:          http://localhost:${PORT}/secret`);
});
