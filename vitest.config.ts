import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';
import { loadEnv } from 'vite';

const network = process.env['MIDNIGHT_NETWORK'] ?? 'local';
const isRemote = network !== 'local';

// Remote runs read their wallet seeds from .env.<network> next to this file
// (gitignored). Shell env still wins over file values.
const envDir = fileURLToPath(new URL('./', import.meta.url));
const envFromFile = isRemote ? loadEnv(network, envDir, '') : {};

export default defineConfig({
  test: {
    environment: 'node',
    globals: true,
    env: envFromFile,
    testTimeout: 10 * 60_000,
    // A remote wallet build plus the faucet funding gate needs far longer than
    // a local devnet's beforeAll. Above the test's 120-minute sync timeout.
    hookTimeout: isRemote ? 150 * 60_000 : 15 * 60_000,
    include: ['src/**/*.test.ts'],
    reporters: ['default'],
    sequence: { concurrent: false },
    disableConsoleIntercept: true,
  },
});
