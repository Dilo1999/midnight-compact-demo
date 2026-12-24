# SPEC — Hello World

<!--
The design card for this example (generation flow step 1, docs/generation-flow.md).
Write it before any Compact: a human reviews this design, not the code.
Keep every heading. Write "None." under a heading that doesn't apply.
Once the code exists, this file and the code must agree: update this file in the
same change as the code.
-->

## Purpose

<!-- One or two sentences: what a user can do, and what stays private. -->

Anyone can store a string in the public ledger, where anyone can read it.
Nothing stays private.

## Roles

<!-- Each actor, and how the contract recognises them (a hashed witness key, a
coin public key, anyone). -->

| Role | Recognised by | Can |
|---|---|---|
| Anyone | Not checked | Replace the stored message |

## Public ledger fields

<!-- Every `export ledger` field: its type, who writes it, and why it must be
public. Anything not listed here must not be on chain. -->

| Field | Type | Written by | Why public |
|---|---|---|---|
| `message` | `Opaque<"string">` | `storeMessage` | It is the greeting the demo shows |

## Private state

<!-- What each role keeps off chain (the PrivateState type in
contract/witnesses.ts), and where it comes from. -->

None.

## Circuits

<!-- One row per exported circuit. "Asserts" lists every guard, with its exact
message; each one gets a negative test. -->

| Circuit | Caller | Args | Effect | Asserts |
|---|---|---|---|---|
| `storeMessage` | Anyone | `newMessage: Opaque<"string">` | Sets `message` to `newMessage` | None |

## Witnesses

<!-- One row per `witness` declaration. Must match the --witnesses flag: none
here means no --witnesses. -->

None.

## Privacy invariants

<!-- "Never on chain: …", one line per secret, ending with → `key`: the key (or
key prefix) of its entry in the assertNotInPublicState call in
src/test/hello-world.sim.test.ts. Keep both ends in step.
Write "None." if the example keeps no secrets. -->

None.

## Accepted leaks

<!-- What an observer does learn, and why that's acceptable here: amounts,
counts, timing, circuit names, links through fees or reused keys. -->

- The full message text and when it was stored. The message is meant to be public.

## Out of scope

<!-- What this example deliberately doesn't do. -->

- Access control: any caller can overwrite the message.

## Test-only contracts

<!-- Optional. Contracts that exist only so the tests can run (a demo token
faucet for the devnet test), named in backticks, e.g. `demo-token`. The lint
leaves their circuits and fields out of the checks above. Add the contract as
contract/<name>.compact: `npm run compile` picks it up and `--derive` wires it
into contract/index.ts and the devnet test. Write "None." or delete this
section if there are none. -->

None.
