# Midnight Compact Smart Contract Demo

Two small smart contracts for [Midnight](https://midnight.network), a blockchain
built for data privacy, written in its contract language, Compact. I built them
to learn how a contract stores public data, and how it can check private data
without publishing it. The project includes simulation tests, a browser demo,
and a script that runs the private-data contract on a local blockchain with real
zero-knowledge proofs.

| Contract | What it does |
|---|---|
| [Hello World](contract/hello-world.compact) | Stores a public message |
| [Secret Proof](contract/secret-proof.compact) | Checks that someone knows a secret without revealing it |

You can run the project in two ways:

1. [In-memory simulation](#1-in-memory-simulation-no-docker): the quickest way to
   try both contracts. No Docker.
2. [Local Midnight blockchain](#2-secret-proof-on-a-local-midnight-blockchain-docker-desktop):
   runs Secret Proof with real transactions and proofs. Needs Docker Desktop.

## The contracts

### Hello World

The `storeMessage` circuit (a contract function) saves a message in the public
ledger, where anyone can read it. The code wraps the message in `disclose()`,
which is how Compact marks data as deliberately public. Anyone can replace the
message.

Design details: [SPEC.md](SPEC.md)

### Secret Proof

The secret and a random salt are *witnesses*: private inputs that never reach the
public ledger.

- `register` stores a *commitment* in the public ledger. This is a fingerprint
  made from the secret and the salt, and it doesn't reveal either one. Each
  deployed contract accepts one registration.
- `proveSecret` checks that the caller's secret and salt match the commitment. If
  they do, it adds 1 to the public `proofCount`. If not, the call fails.

Design details: [SPEC-secret-proof.md](SPEC-secret-proof.md)

## 1. In-memory simulation (no Docker)

The simulation runs the compiled contracts in memory. It doesn't use a
blockchain, a wallet or tokens, and it doesn't generate zero-knowledge proofs.

### What you need

- Ubuntu on WSL 2. The Compact compiler doesn't run directly on Windows.
- Node.js 22 or later, installed inside Ubuntu.

### Compile and test

In an Ubuntu terminal, from the project folder:

```bash
npm install
npm run compile:fast
npm run typecheck
npm run test:sim
```

The first compile downloads the Compact compiler if it's missing.
`compile:fast` skips the proving keys, which the simulation doesn't need.

**Previously recorded run (2026-12-24):** all 10 simulation tests passed, 3 for
Hello World and 7 for Secret Proof.

```text
 ✓ src/test/hello-world.sim.test.ts (3 tests)
 ✓ src/test/secret-proof.sim.test.ts (7 tests)

 Test Files  2 passed (2)
      Tests  10 passed (10)
```

### Try it in the browser

After compiling, start the demo server:

```bash
npm run demo
```

Keep the terminal open and visit:

- Hello World: <http://localhost:5180>
- Secret Proof: <http://localhost:5180/secret>

Both pages simulate the contracts in memory. They aren't connected to the local
blockchain in the next section. Press `Ctrl+C` to stop the server, which also
erases everything stored in the demo.

## 2. Secret Proof on a local Midnight blockchain (Docker Desktop)

This runs a private Midnight network on your own computer. `register` and `prove`
generate real zero-knowledge proofs and submit transactions to that local chain.
It uses a built-in test wallet, so you don't need real tokens.

### What you need

- Everything from section 1, including `npm install`.
- Docker Desktop, running on Windows.
- A copy of the project in a Windows folder as well as the main copy in Ubuntu.

My setup has Docker's WSL integration turned off, so I use two terminals:

| Terminal | Project copy | Used for |
|---|---|---|
| Windows PowerShell | Windows copy | `docker compose` commands |
| Ubuntu (WSL) | Main copy | All `npm` and `mnkit` commands |

### Start the network

In **PowerShell**, from the Windows copy:

```powershell
docker compose up -d --wait
```

This starts a Midnight node, an indexer and a proof server. The first run
downloads their images.

### Compile and deploy

In **Ubuntu**, from the main copy:

```bash
npm run compile
npm run wait:dust
npx mnkit deploy secret-proof
```

- `compile` also creates the proving keys needed for real proofs.
- `wait:dust` waits until the test wallet has DUST, which pays transaction fees.
- `deploy` saves the contract's address in `deployments/local.json`.

### Register and prove a secret

Still in **Ubuntu**:

```bash
npm run secret:local -- status
npm run secret:local -- register "demo-secret-123"
npm run secret:local -- prove "demo-secret-123"
npm run secret:local -- prove "wrong-secret"
npm run secret:local -- status
```

`status` shows the public ledger. The wrong secret should be rejected, and
`proofCount` should be 1 at the end.

Use a throwaway secret, never a real password: your terminal saves these commands
in its history. To register a different secret, deploy the contract again.

### Stop the network

In **PowerShell**, from the Windows copy:

```powershell
docker compose down
```

**This deletes the local chain and every contract deployed on it.** Next time,
start the network and deploy again.

### What has been tested

Previously recorded local run (2026-12-24):

| Step | Result |
|---|---|
| Deploy Secret Proof | Succeeded |
| Register a secret | Succeeded |
| Prove the correct secret | Succeeded; `proofCount` became 1 |
| Prove a wrong secret | Rejected before a transaction was submitted |

Hello World has been tested in simulation only. The automated devnet test suite
(`npm run test:local`) has not been run.

## Keep private files out of the repository

Don't commit `.env` files, `.mnkit/private-state/`, wallet seeds or other wallet
secrets, or local logs (`logs/`). The included [.gitignore](.gitignore) covers the
`.env` files and both folders, but it can't catch a secret pasted into another
file. Check `git status` before you push.
