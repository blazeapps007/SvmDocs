# Upgrades

## Abstract

SteemVM changes its software in place, with the Cosmos SDK `x/upgrade` module and
[cosmovisor](https://docs.cosmos.network/main/build/tooling/cosmovisor). A governance proposal carrying
`MsgSoftwareUpgrade` schedules a **plan** (a name and a height). At that height every node stops, cosmovisor
switches to the new binary, and the new binary runs the plan's **upgrade handler** before producing the next block.
There is no new genesis, no chain ID change and no resync.

This page covers the protocol side and the history of SteemVM's upgrade handlers. For the operator side (staging the
binary with `update.sh`, cosmovisor layout, recovering a halted node), see [Upgrades](/validate/upgrades); for how
store migrations work, see [Migrations and state export](../concepts/migrations.md).

## Plan names

A plan's name must match three things exactly:

- the upgrade handler registered in
  [`app/upgrades.go`](https://github.com/blazeapps007/SteemVirtualMachine-EVM/blob/release/v0.0.9/app/upgrades.go)
  (for example `v0.0.9`);
- the release's Makefile `VERSION` (`0.0.9`, stamped into `steemvmd version`), with a leading `v`;
- the cosmovisor directory the new binary is staged in, `cosmovisor/upgrades/v0.0.9/bin`, and the Docker image tag
  `steemblazer/steemvmd:v0.0.9`.

A node that reaches the height without a handler of that name halts with an upgrade-needed error; a binary with the
handler that starts before the height refuses to run ("binary updated before trigger"). The Docker entrypoint keeps a
node with existing chain state on its genesis binary until cosmovisor switches it.

## Upgrade history

Mainnet (`SteemVM-Manaslu-81630`) was launched fresh from genesis on release **v0.0.8**, on 2026-11-04. The handlers
`v0.0.3` to `v0.0.8` were written for an earlier chain and never run on mainnet: its genesis already contains their
results. **v0.0.9** is mainnet's first in-place upgrade.

| Handler | What it did on the earlier chain | Store changes |
| --- | --- | --- |
| `v0.0.3` | Ran module migrations; registered SBD as a native coin with its ERC-20 precompile at `0x…0901`; set distribution `community_tax` to 0 (the fee split replaces it); activated the oracledata precompile `0x…0902` | Added the `oracledata` and `oracle` stores |
| `v0.0.4` | cosmos/evm v0.7.2 and Cosmos SDK v0.54.4 security fixes; payout attestations checked against the withdrawal's amount and asset | none |
| `v0.0.5` | Closed routes around the validator identity gate (authz limiter, ICA, gated staking precompile); enforced the 1 gwei EVM gas floor and re-activated the staking precompile (`enforceEVMPolicy`) | none |
| `v0.0.6` | cosmos/evm v0.7.3, ibc-go v11.2.0, cosmos/go-ethereum v1.17.2-cosmos-1 | none |
| `v0.0.7` | Blocked every module account in x/bank, which fixed `bridgeOut` through the precompile | none |
| `v0.0.8` | Identity rule moved into x/staking's message server; payout attestations carry the recipient and memo; bridge-out to the gateway or with a memo over 256 bytes refused; new Steem payout format | none |
| `v0.0.9` | See [below](#v009) | none |

On a fresh chain, `InitChainer` and the genesis file do what `v0.0.3` and `v0.0.5` did: the SBD pair is registered
by `app/register_sbd.go`, and the genesis sets `community_tax` 0, the 1 gwei gas floor and the active precompiles.

## v0.0.9

Release v0.0.9 is governance proposal **#3**, submitted 2026-12-08 under the 7-day voting period. Voting ends
2026-12-15 23:59 UTC. If it passes, the plan `v0.0.9` runs at height **595,320**, about 2026-12-20 03:15 UTC
(09:00 Nepal time). Until it passes, `steemvmd q upgrade plan` shows no plan. Its stack: Go
1.26.11, Cosmos SDK v0.54.5, cosmos/evm v0.7.5, CometBFT v0.39.4, ibc-go v11.2.0, image `steemblazer/steemvmd:v0.0.9`.

### What the handler does

In the upgrade block, in this order:

1. **Module migrations** (`RunMigrations`). This runs x/feegrant's store migration from consensus version 2 (what
   mainnet runs today) to 3, which comes with Cosmos SDK v0.54.5. SteemVM's own modules (`steembridge`, `oracle`,
   `oracledata`, `steemvm`) stay at version 1.
2. **End of proposal 1's slashing relief** (`OracleKeeper.RestoreSlashing`). If `x/oracle` still has proposal 1's
   values (`slash_window` 100800, `slash_fraction` 0.001), it restores the defaults, 14400 and 0.01, and clears the
   current oracle tallies, which were counted without the grace period. If governance changed either value since,
   it leaves both alone. Either way it emits one `oracle_slashing_restore` event.
3. **Controlled EVM transaction reversal** (`reverseTestTransfers`, only on chain ID `SteemVM-Manaslu-81630`). Test
   transfers that one address sent on purpose, between blocks 123703 and 268015, to five EVM addresses are moved back
   to the sender without the holders' signatures: up to 50,415,000 SHERPA (through the token contract's own
   `transfer`) and, per address, at most the STEEM it received from the sender, net of what it sent back and paid in
   gas. Each move runs on a branch of the state that is kept only if it succeeds; a move that fails is logged and
   skipped, so it can't stop the upgrade. Each successful move emits an `evm_tx_reversed` event (`asset`, `from`,
   `to`, `amount`). See [Incident response](../security/incident-response.md).

No store is added or removed: the new bridge-duty collections live in the existing `steembridge` store.

### What changes with the binary

| Area | Change |
| --- | --- |
| Bridge duty | Bridge events are scored `bridge_grace_blocks` (100) after they finalize, so an attestation shortly after the 2/3 threshold counts ([steembridge](steembridge.md#bridge-duty-and-oracle-slashing)) |
| Validator identity | `description.details` no longer needs the Steem public keys; the moniker must still be an active name link owned by the operator ([staking](staking.md#validator-identity-gate)) |
| cosmos/evm v0.7.3 → v0.7.5 | Two state-breaking security releases (v0.7.4: 6 advisories, v0.7.5: 25) |
| EVM | The Osaka hardfork is active from the upgrade height: per-transaction gas cap 16,777,216 (EIP-7825), the CLZ opcode, MODEXP bounds and repricing, P256VERIFY at `0x…0100` as go-ethereum's precompile. Block `max_gas` stays `-1` ([evm](evm.md)) |
| Ante | A `MsgEthereumTx` executes only if the EVM ante handler verified it for the same sender in the same transaction ([ante handler](ante.md#dispatch)) |
| Block proposals | The proposer re-runs the full ante chain on every transaction, so an expired transaction is not proposed |
| JSON-RPC | Custom JavaScript tracers are off unless `json-rpc.enable-custom-js-tracers` is set |
| Cosmos SDK v0.54.4 → v0.54.5 | Includes the x/feegrant store migration |
| Burn address | Coins sent to `0x000000000000000000000000000000000000dEaD` are burned at the end of the block by the `steemblackhole` sweep ([Fees and burn](../fees-and-burn.md#burning-steem-yourself)) |

EIP-712 signing of Cosmos transactions is not supported in v0.0.9 (see [Signing](../concepts/signing.md)).

### Proposal

```json
{
  "@type": "/cosmos.upgrade.v1beta1.MsgSoftwareUpgrade",
  "authority": "steem10d07y265gmmuvt4z0w9aw880jnsr700jvhcqmf",
  "plan": { "name": "v0.0.9", "height": "…", "info": "" }
}
```

See [Drafting a proposal](../steemvmd-cli/proposal-draft.md#example-a-software-upgrade).

## Client

| Command | Description |
| --- | --- |
| `steemvmd q upgrade plan` | The scheduled plan, if any |
| `steemvmd q upgrade applied [name]` | The height at which a named upgrade was applied |
| `steemvmd q upgrade module-versions` | Consensus version of every module |
| `steemvmd q upgrade authority` | The upgrade authority (the gov module account) |
| `steemvmd tx upgrade software-upgrade [name] --upgrade-height [height] …` | Submit a software-upgrade proposal |
| `steemvmd tx upgrade cancel-software-upgrade …` | Submit a proposal cancelling the scheduled plan |

REST: `/cosmos/upgrade/v1beta1/current_plan`, `/cosmos/upgrade/v1beta1/applied_plan/{name}`,
`/cosmos/upgrade/v1beta1/module_versions`.
