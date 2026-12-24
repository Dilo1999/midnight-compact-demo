# SPEC — Secret proof

## Purpose

Someone registers a secret, then proves later that they know it. The secret
stays private. It runs in the in-memory simulation, or on the local devnet
through `mnkit deploy secret-proof` and `scripts/secret-proof-local.ts`. The
devnet test suite doesn't cover it.

## Roles

| Role | Recognised by | Can |
|---|---|---|
| First caller | Not checked | Register one secret |
| Secret holder | Knows the secret and its salt | Prove knowledge, any number of times |

## Public ledger fields

| Field | Type | Written by | Why public |
|---|---|---|---|
| `registered` | `Boolean` | `register` | Stops the secret from being replaced |
| `commitment` | `Bytes<32>` | `register` | Proofs are checked against it |
| `proofCount` | `Counter` | `proveSecret` | Shows that proofs succeeded |

## Private state

`secret` (SHA-256 of the text the user types) and `salt` (32 random bytes), in
`contract/secret-proof-witnesses.ts`. Losing either makes proving impossible.

## Circuits

| Circuit | Caller | Args | Effect | Asserts |
|---|---|---|---|---|
| `register` | Anyone, once | None | Stores the commitment | `a secret is already registered` |
| `proveSecret` | Secret holder | None | Adds 1 to `proofCount` | `no secret is registered`, `wrong secret` |

## Witnesses

| Witness | Returns | From private state |
|---|---|---|
| `secret` | `Bytes<32>` | `secret` |
| `salt` | `Bytes<32>` | `salt` |

## Privacy invariants

Checked in `src/test/secret-proof.sim.test.ts`.

- Never on chain: the secret → `secret`, `secretText`
- Never on chain: the salt → `salt`

## Accepted leaks

- That a secret was registered, how many proofs succeeded, and when.

## Out of scope

- Identifying who made a proof: anyone given the secret and salt can make one.
