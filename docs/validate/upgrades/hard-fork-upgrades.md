---
sidebar_position: 5
---

# Hard Fork Upgrades

One of the limitations of the normal upgrade procedure
[via governance](./index.md#governance-proposal) is that it requires waiting for the
entire duration of the voting period. Some chains therefore ship "hard fork" logic: a patch release that schedules an
upgrade at a predefined block height in code, without a governance proposal.

**SteemVM has no such mechanism.** No release contains code that schedules an upgrade by itself, and every upgrade so
far has gone through a governance software upgrade proposal (see [List of Upgrades](./list-of-upgrades)).

## Faster options on SteemVM

When a fix can't wait for a full voting period, these are the options:

- **Expedited proposal.** A governance proposal can be submitted as expedited: its voting period is 1 day instead of
  the regular period (2 days at genesis, 7 days once proposal #2 passes), it needs a 50 STEEM deposit instead of
  10, and it passes with 66.7% of the votes instead of 50%. If an expedited proposal doesn't reach its threshold,
  it falls back to a regular proposal.
- **Stage early.** Validators can stage a release as soon as it is published, before its proposal passes:
  `./update.sh --stage vX.Y.Z`. cosmovisor uses it only if a plan with exactly that name reaches its height, so the
  upgrade itself happens at the height with no one needing to act.
- **Coordinated halt.** In an emergency, validators can agree off-chain on a halt height and set `halt-height` in
  `app.toml`. Every node stops after committing that block; validators then switch binaries and restart together.
  Once validators holding more than 2/3 of the voting power are back, the chain continues. This needs every
  validator to act, so it is a last resort.

:::info
**Important**: Whatever the route, a state-machine breaking release must be switched to by validators holding more
than 2/3 of the voting power at the same height, or the chain halts until they do. Announce a release early, publish
its images (`steemblazer/steemvmd:<version>` and the three oracle images) before the height, and give validators time
to stage it.
:::

SteemVM's v0.0.9 release also tests a different kind of emergency tool: reversing specific EVM transactions by
validator consensus inside an upgrade, without halting the chain. See
[Incident Response](/protocol/security/incident-response).
