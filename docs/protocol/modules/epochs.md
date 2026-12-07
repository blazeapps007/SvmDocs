# `epochs`

## Abstract

This document describes the `x/epochs` module as it runs on SteemVM. It is the standard Cosmos SDK (v0.54.4)
module, wired in `app/app_config.go`.

Often, when working with the [Cosmos SDK](https://github.com/cosmos/cosmos-sdk), we would like to run certain pieces
of code every so often. The purpose of `x/epochs` is to let other modules be signaled that a certain amount of
(wall-clock) time has passed, without each of them keeping its own timer. Modules subscribe through hooks.

On SteemVM the module keeps four timers running, but **no module subscribes to them**: no SteemVM, cosmos/evm or
SDK module registers epoch hooks in this app. SteemVM's periodic logic counts blocks instead: the oracle
`slash_window` and `vote_period`, and the bridge timeouts. The epochs are informational only.

## Contents

1. **[Concepts](#concepts)**
2. **[State](#state)**
3. **[Events](#events)**
4. **[Hooks](#hooks)**
5. **[Queries](#queries)**
6. **[Block-Time Drifts](#block-time-drifts)**

## Concepts

An epoch is a named timer with a fixed duration. When a block's time passes the end of the current epoch, the module
ends that epoch and starts the next one, in BeginBlock, and calls the `AfterEpochEnd` and `BeforeEpochStart` hooks
of any subscribed module.

Epochs are based on block time, not block height, so they keep wall-clock length if block times change.

## State

### EpochInfo

Each timer is an `EpochInfo`, stored under its identifier:

| Field | Description |
| --- | --- |
| `identifier` | Unique name of the epoch |
| `start_time` | Time the epoch timer starts counting from |
| `duration` | Length of one epoch |
| `current_epoch` | Number of the current epoch |
| `current_epoch_start_time` | Start time of the current epoch |
| `epoch_counting_started` | Whether counting has begun |
| `current_epoch_start_height` | Block height at which the current epoch began |

### Genesis State

The mainnet genesis (`Instructions/genesis.json`) contains the module's four default epochs:

| Identifier | Duration |
| --- | --- |
| `minute` | `60s` |
| `hour` | `3600s` |
| `day` | `86400s` |
| `week` | `604800s` |

Their `start_time` was left empty in the genesis file, so counting started at the chain's genesis time
(2026-11-04T23:48:54Z).

## Events

The module emits typed events in BeginBlock:

| Type | Attributes | When |
| --- | --- | --- |
| `cosmos.epochs.v1beta1.EventEpochEnd` | `epoch_number` | An epoch ends |
| `cosmos.epochs.v1beta1.EventEpochStart` | `epoch_number`, `epoch_start_time` | An epoch starts |

## Hooks

```go
type EpochHooks interface {
    // the first block whose timestamp is after the duration is counted as the end of the epoch
    AfterEpochEnd(ctx context.Context, epochIdentifier string, epochNumber int64) error
    // new epoch is next block of epoch end block
    BeforeEpochStart(ctx context.Context, epochIdentifier string, epochNumber int64) error
}
```

A module that wants epoch signals implements `EpochHooks` and checks `epochIdentifier` to react only to the epochs
it cares about. The epochs module runs each hook in a cached context and ignores a hook error (it is logged), so a
failing hook can't halt the chain.

No module implements these hooks on SteemVM today.

## Queries

| Command | REST endpoint | Description |
| --- | --- | --- |
| `steemvmd q epochs epoch-infos` | `/cosmos/epochs/v1beta1/epochs` | All running epochs |
| `steemvmd q epochs current-epoch [identifier]` | `/cosmos/epochs/v1beta1/current_epoch` | Current epoch number of one identifier |

```bash
curl https://api.steemvmscan.com/cosmos/epochs/v1beta1/epochs
```

The module has no transaction messages.

## Block-Time Drifts

An epoch ends at the first block whose time is after the end of the epoch, so each epoch ends slightly later than its
nominal end. The next epoch's start time is computed from the previous start time plus the duration, not from the
block time, so this lateness does not accumulate.

If the chain halts for longer than an epoch, it catches up one epoch per block after it restarts.
