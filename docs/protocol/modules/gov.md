# Governance

## Abstract

SteemVM is governed on chain with the standard Cosmos SDK (v0.54.5) `x/gov` module. Bonded STEEM votes on
proposals; a proposal can carry any message whose `authority` is the gov module account, so governance is how every
module parameter changes, how software upgrades are scheduled and how the community pool is spent.

The gov module account, the `authority` of every `MsgUpdateParams`, `MsgSoftwareUpgrade` and `MsgCommunityPoolSpend`,
is `steem10d07y265gmmuvt4z0w9aw880jnsr700jvhcqmf`.

For how to write and submit a proposal, see [Drafting a proposal](../steemvmd-cli/proposal-draft.md).

## Parameters

| Parameter | Mainnet value | Meaning |
| --- | --- | --- |
| `min_deposit` | `10000000000000000000asteem` (10 STEEM) | Deposit needed for a proposal to enter voting |
| `min_initial_deposit_ratio` | `0` | No part of the deposit is required at submission |
| `min_deposit_ratio` | `0.01` | A later deposit must be at least 1% of `min_deposit` |
| `max_deposit_period` | `172800s` (48 hours) | Time to reach `min_deposit` |
| `voting_period` | `172800s` (48 hours); `604800s` (7 days) if proposal 2 passes | Voting time of a normal proposal |
| `quorum` | `0.334` | Share of bonded stake that must vote |
| `threshold` | `0.5` | Share of non-abstain votes that must be Yes |
| `veto_threshold` | `0.334` | Share of votes that, as No with Veto, rejects the proposal |
| `expedited_voting_period` | `86400s` (24 hours) | Voting time of an expedited proposal |
| `expedited_threshold` | `0.667` | Yes share an expedited proposal needs |
| `expedited_min_deposit` | `50000000000000000000asteem` (50 STEEM) | Deposit for an expedited proposal |
| `proposal_cancel_ratio` | `0.5` | Share of the deposit burned when the proposer cancels |
| `proposal_cancel_dest` | empty | Cancelled deposits are burned |
| `burn_vote_quorum` | `false` | Deposits are refunded when quorum isn't reached |
| `burn_proposal_deposit_prevote` | `false` | Deposits of proposals that never reach voting are refunded |
| `burn_vote_veto` | `true` | Deposits of proposals vetoed are burned |

These are the genesis values (`Instructions/genesis.json`). Proposal 2, in its voting period at the time of writing
(voting ends 2026-12-08 23:49 UTC), changes only `voting_period`, from 48 hours to 7 days; every other value stays.
Check the live values with `steemvmd q gov params` or
[`https://api.steemvmscan.com/cosmos/gov/v1/params/voting`](https://api.steemvmscan.com/cosmos/gov/v1/params/voting).

An expedited proposal that doesn't reach `expedited_threshold` by the end of its 24 hours is not rejected: it becomes
a normal proposal, its voting period is extended to the normal `voting_period`, and it needs the normal `threshold`.

## Voting

Options are `yes`, `no`, `no_with_veto` and `abstain`; a weighted vote splits one's power among them. Voting power is
bonded stake at the end of the voting period. A delegator who doesn't vote inherits its validator's vote; a delegator's
own vote overrides it. A proposal passes when turnout reaches `quorum`, No with Veto stays below `veto_threshold` and
Yes reaches `threshold` of the non-abstain votes (`expedited_threshold` for an expedited proposal).

```bash
steemvmd q gov proposals --node https://rpc.steemvmscan.com:443
steemvmd tx gov vote 2 yes --from mykey --chain-id SteemVM-Manaslu-81630 --gas-prices 1000000000asteem
```

Contracts can submit proposals and vote through the gov precompile at `0x0000000000000000000000000000000000000805`.

## What governance controls

| Area | Message (`@type`) | Notes |
| --- | --- | --- |
| Bridge and name service | `/steemvm.steembridge.v1.MsgUpdateParams` | Not the gateway account, which is a constant (`svm.bank`); see [steembridge](steembridge.md#parameters) |
| Oracle slashing | `/steemvm.oracle.v1.MsgUpdateParams` | See [oracle](oracle.md#parameters) |
| Price feed | `/steemvm.oracle.data.v1.MsgUpdateParams` | |
| EVM | `/cosmos.evm.vm.v1.MsgUpdateParams` | Active precompiles, access control |
| Fee market | `/cosmos.evm.feemarket.v1.MsgUpdateParams` | Keep `min_gas_price` at 1 gwei, see [feemarket](feemarket.md#parameters) |
| ERC-20 token pairs | `/cosmos.evm.erc20.v1.MsgUpdateParams`, `MsgToggleConversion` | |
| Staking, slashing, distribution, mint, gov, auth, bank, consensus | each module's `MsgUpdateParams` | |
| Software upgrades | `/cosmos.upgrade.v1beta1.MsgSoftwareUpgrade`, `MsgCancelUpgrade` | See [Upgrades](upgrade.md) |
| Community pool | `/cosmos.distribution.v1beta1.MsgCommunityPoolSpend` | Funded by 25% of transaction fees |
| `steemvm` placeholder | `/steemvm.steemvm.v1.MsgUpdateParams` | Empty parameter set |

A `MsgUpdateParams` replaces the module's **whole** parameter set: start from the current values and change only what
you mean to change.

The bridge's design limits what governance can do to bridged funds: the gateway account can't be changed, and no
parameter lets coins be bridged out beyond what was bridged in.

## Proposal history

| # | Title | Type | Status | Content |
| --- | --- | --- | --- | --- |
| 1 | Soften x/oracle slashing until the bridge grace-window upgrade | expedited | passed (voting ended 2026-11-25) | `x/oracle` `slash_window` 14400 → 100800, `slash_fraction` 0.01 → 0.001 |
| 2 | Set the governance voting period to 7 days | normal | voting, ends 2026-12-08 23:49 UTC | `x/gov` `voting_period` 172800s → 604800s |
| 3 | v0.0.9 software upgrade (planned) | normal | not yet submitted | Plan `v0.0.9`, see [Upgrades](upgrade.md#v009) |

Proposal 1's relief is temporary: the v0.0.9 upgrade handler restores the defaults (see
[oracle](oracle.md#upgrade-v009)). Proposal 3 will be the first proposal under the 7-day voting period if proposal 2
passes.

## Client

| Command | Description |
| --- | --- |
| `steemvmd q gov params` | Governance parameters |
| `steemvmd q gov proposals`, `steemvmd q gov proposal [id]` | Proposals |
| `steemvmd q gov tally [id]`, `steemvmd q gov votes [id]` | Current tally and votes |
| `steemvmd tx gov submit-proposal [file]` | Submit a proposal (JSON with messages, metadata, deposit, title, summary, `expedited`) |
| `steemvmd tx gov draft-proposal` | Write a proposal skeleton interactively |
| `steemvmd tx gov deposit [id] [amount]` | Add to a proposal's deposit |
| `steemvmd tx gov vote [id] [option]`, `steemvmd tx gov weighted-vote [id] [options]` | Vote |
| `steemvmd tx gov cancel-proposal [id]` | Cancel your own proposal before voting ends |

REST: `/cosmos/gov/v1/params/{params_type}`, `/cosmos/gov/v1/proposals`, `/cosmos/gov/v1/proposals/{proposal_id}`,
`/cosmos/gov/v1/proposals/{proposal_id}/tally`.
