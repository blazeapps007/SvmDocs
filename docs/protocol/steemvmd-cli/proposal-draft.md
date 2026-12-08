---
sidebar_position: 7
---

# Drafting a proposal

SteemVM is governed on chain with the Cosmos SDK `x/gov` module. Parameter changes of every module, software
upgrades and community pool spends all go through a proposal that bonded STEEM votes on. This page shows how to
write one with `steemvmd`.

Current governance parameters on mainnet:

| Parameter | Value |
| --- | --- |
| Minimum deposit | 10 STEEM (`10000000000000000000asteem`) |
| Deposit period | 2 days |
| Voting period | 2 days; 7 days if proposal 2 passes (its vote ends 2026-12-08 23:49 UTC) |
| Quorum / threshold / veto | 33.4% / 50% / 33.4% |
| Expedited proposals | 1-day voting, 66.7% threshold, 50 STEEM minimum deposit |

The gov module account, the `authority` of every `MsgUpdateParams` and `MsgSoftwareUpgrade`, is
`steem10d07y265gmmuvt4z0w9aw880jnsr700jvhcqmf`. Check the live values with `steemvmd q gov params`. Every parameter,
what governance controls and the proposal history are on the [Governance](../modules/gov.md) page.

## Command Syntax

```bash
steemvmd tx gov draft-proposal [flags]
```

The `draft-proposal` command is part of the Cosmos SDK governance module. It writes a skeleton proposal file
(`draft_proposal.json`) and, unless you pass `--skip-metadata`, a metadata file (`draft_metadata.json`). It does not
broadcast anything.

## Usage

To create a draft proposal using the `steemvmd tx gov draft-proposal` command, follow these steps:

1. Run the command

   ```bash
   steemvmd tx gov draft-proposal
   ```

2. The command will present a list of proposal types for selection:

   ```bash
   Use the arrow keys to navigate: ↓ ↑ → ←
    ? Select proposal type:
        text
        community-pool-spend
        software-upgrade
        cancel-software-upgrade
      ▸ other
   ```

   For anything else, such as a parameter change, choose `other`. It shows every message type the chain knows, for
   example the SteemVM ones:

    ```bash
    ✔ other
    Use the arrow keys to navigate: ↓ ↑ → ←
    ? Select proposal message type::
    ↑   /steemvm.oracle.v1.MsgUpdateParams
      ▸ /steemvm.oracle.data.v1.MsgUpdateParams
        /steemvm.steembridge.v1.MsgUpdateParams
        /cosmos.evm.vm.v1.MsgUpdateParams
    ↓   /cosmos.evm.feemarket.v1.MsgUpdateParams
    ```

3. Follow the on-screen instructions to complete the process.
   The command will generate a JSON file that you can use for your proposal.

4. Once the JSON file is generated,
   you can make any necessary changes to the proposal information within the file.

5. Finally, use the generated JSON file as input when submitting
   your proposal using the `steemvmd tx gov submit-proposal` command.

    ```bash
    steemvmd tx gov submit-proposal draft_proposal.json \
      --from <key> --chain-id SteemVM-Manaslu-81630 \
      --gas auto --gas-adjustment 1.3 --gas-prices 1000000000asteem
    ```

:::warning
A `MsgUpdateParams` replaces **all** parameters of its module. Start from the current values
(`steemvmd q <module> params`, or the REST API) and change only what you mean to change.
:::

## Example: a parameter change

Proposal 1 on mainnet changed two `x/oracle` slashing parameters and was submitted as an expedited proposal. Its
message, with every parameter of the module listed:

```json
{
  "messages": [
    {
      "@type": "/steemvm.oracle.v1.MsgUpdateParams",
      "authority": "steem10d07y265gmmuvt4z0w9aw880jnsr700jvhcqmf",
      "params": {
        "slash_window": "100800",
        "slash_fraction": "0.001000000000000000",
        "min_valid_per_window": "0.500000000000000000",
        "w_price": "0.500000000000000000",
        "w_bridge": "0.500000000000000000",
        "duty_floor": "0.000000000000000000",
        "reward_distribution_window": "432000",
        "bridge_grace_blocks": "100"
      }
    }
  ],
  "metadata": "",
  "deposit": "50000000000000000000asteem",
  "title": "Soften x/oracle slashing until the bridge grace-window upgrade",
  "summary": "…",
  "expedited": true
}
```

## Example: a software upgrade

SteemVM upgrades in place through `x/upgrade` and cosmovisor. The release `v0.0.9`, mainnet's first in-place
upgrade, will be proposed as governance **proposal #3**; at the time of writing it has not been submitted. The plan
name must be exactly the release version, `v0.0.9`: it must match the upgrade handler registered in
`app/upgrades.go`, the `Makefile` `VERSION`, and the cosmovisor directory `cosmovisor/upgrades/v0.0.9`.

Either draft it with `draft-proposal` (type `software-upgrade`), or use the upgrade module's own command:

```bash
steemvmd tx upgrade software-upgrade v0.0.9 \
  --upgrade-height <height> \
  --title "SteemVM v0.0.9" \
  --summary "<what the upgrade does and how operators prepare>" \
  --deposit 10000000000000000000asteem \
  --from <key> --chain-id SteemVM-Manaslu-81630 \
  --gas auto --gas-adjustment 1.3 --gas-prices 1000000000asteem
```

The resulting message looks like this in a proposal file:

```json
{
  "@type": "/cosmos.upgrade.v1beta1.MsgSoftwareUpgrade",
  "authority": "steem10d07y265gmmuvt4z0w9aw880jnsr700jvhcqmf",
  "plan": {
    "name": "v0.0.9",
    "height": "<height>",
    "info": ""
  }
}
```

Pick a height far enough ahead to cover the deposit period and the voting period (7 days once proposal 2 has
passed) plus time for operators to stage the new binary (~6 s blocks: about 14,400 blocks a day). For v0.0.9 the
height is planned about 5 days after the end of its 7-day vote. What the v0.0.9 handler does is on the
[Upgrades](../modules/upgrade.md#v009) page. Once the proposal passes, operators stage the release with
`update.sh` and cosmovisor switches binaries at the height. See [Upgrades](/validate/upgrades).

## Voting

```bash
steemvmd tx gov vote <proposal-id> yes \
  --from <key> --chain-id SteemVM-Manaslu-81630 --gas-prices 1000000000asteem
```

Options are `yes`, `no`, `no_with_veto` and `abstain`. A delegator who doesn't vote inherits its validator's vote;
a delegator's own vote overrides it.
