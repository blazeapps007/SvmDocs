---
sidebar_position: 2
---

# List of Upgrades

Check the details and requirements for each mainnet upgrade.

#### Mainnet (`SteemVM-Manaslu-81630`)

| Version | Planned | Breaking | Data Reset | Manual Upgrade Only | Upgrade Height |
|---------|:-------:|:--------:|:----------:|:-------------------:|----------------|
| [`v0.0.9`](https://github.com/blazeapps007/SteemVirtualMachine-EVM/tree/release/v0.0.9) | Yes | Yes | No | No | Pending: to be proposed as governance proposal #3, which sets the height |
| [`v0.0.8`](https://github.com/blazeapps007/SteemVirtualMachine-EVM/tree/release/v0.0.8) | — | — | — | — | Genesis (mainnet launched fresh on this version) |

SteemVM has no public testnet.

### v0.0.9

Mainnet's first in-place upgrade, run by cosmovisor. No resync and no new genesis.

- **cosmos/evm v0.7.3 → v0.7.5**: two security releases (6 and 25 advisories). Every `MsgEthereumTx` must be verified
  by the EVM ante handler for the same sender in the same transaction, and block proposals re-run the full ante
  checks on every transaction.
- **Osaka hardfork** active from the upgrade height: a per-transaction gas cap of 16,777,216 (EIP-7825), the `CLZ`
  opcode, `MODEXP` bounds and repricing, and `P256VERIFY` at `0x100` as go-ethereum's precompile. The block gas limit
  stays unlimited.
- **Bridge duty grace period**: a bridge event is scored `bridge_grace_blocks` (100 blocks, about 10 minutes) after it
  finalizes, against the validators bonded when it finalized, so a slightly late attestation counts. Late payout
  attestations are recorded too.
- **End of proposal 1's slashing relief**: if `slash_window` and `slash_fraction` still have proposal 1's values
  (100,800 blocks, 0.1%), the upgrade restores 14,400 blocks (about 1 day) and 1%, and clears the miss counts
  collected so far. It emits one `oracle_slashing_restore` event.
- **Controlled EVM transaction reversal**: in the upgrade block, test transfers made on purpose from
  `0xde3c86e588cc0760b91f33a14d712e494f150795` to five EVM addresses are moved back to it (up to 158.282 STEEM and
  50,415,000 SHERPA), each with an `evm_tx_reversed` event. It runs only on `SteemVM-Manaslu-81630`, creates or
  destroys nothing, and skips any transfer that can't be made.
- **Node hardening**: a running node holds no account keys, `allow-insecure-unlock` is off by default, and custom
  JavaScript tracers are off unless `json-rpc.enable-custom-js-tracers` is set.
- **Cosmos SDK v0.54.4 → v0.54.5**, built with Go 1.26.11 (`klauspost/compress` v1.20.5, `golang.org/x/crypto`
  v0.60.0).
- **Validator details are free text**: `MsgCreateValidator` and `MsgEditValidator` still need the moniker to be an
  active name link owned by the operator, but no longer need `owner/active/posting=STM...` keys in `details`.
- **Images**: `steemblazer/steemvmd:v0.0.9` and `steemblazer/steemvm-oracle-{go,python,js}:v0.0.9`. The v0.0.9 oracle
  clients work with the chain before and after the upgrade, poll Steem every 15 seconds, and also attest deposits
  other validators already confirmed if they are less than 24 hours old.

**What validators do** (from the v0.0.8 checkout):

```bash
git fetch origin
git checkout release/v0.0.9
./update.sh --stage v0.0.9
```

Switch branches with `git checkout` first: v0.0.8's own `update.sh`, given the new branch, would reset and re-sync the
node. Governance proposal #2 (a 7-day regular voting period, vote ends 8 December 2026 at 23:49 UTC) comes first;
proposal #3 then schedules the upgrade. See [Upgrade to v0.0.9](../upgrade-to-v0-0-9.md) for the full guide and
[Automated Upgrades](./automated-upgrades.md#upgrading-from-v008-to-v009). Release notes:
[`Post.md`](https://github.com/blazeapps007/SteemVirtualMachine-EVM/blob/release/v0.0.9/Post.md).

### v0.0.8

The mainnet genesis version. Mainnet was launched fresh from `Instructions/genesis.json`, anchored to Steem block
111044119, with cosmos/evm v0.7.3. A new node can replay the chain from genesis on this one binary until the v0.0.9
upgrade height.

#### Upgrade handlers from an earlier chain

`app/upgrades.go` also registers the handlers `v0.0.3` to `v0.0.8`. They belong to an earlier SteemVM chain that was
upgraded in place before mainnet was launched. They are dormant on mainnet: mainnet started on v0.0.8, and its genesis
and `InitChainer` already contain what those handlers set up (the SBD registration, the 1 gwei gas floor,
`community_tax = 0`).
