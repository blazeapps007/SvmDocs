---
sidebar_position: 4
---

# Module Accounts

Some modules have their own module account. Think of this as a wallet that can only be controlled by that module.
A module account's address is derived from its name, so it is the same on every chain that uses the name;
only the `steem` prefix makes it a SteemVM address.

Below is a table of SteemVM's module accounts, their addresses and permissions, as wired in
[`app/app_config.go`](https://github.com/blazeapps007/SteemVirtualMachine-EVM/blob/release/v0.0.9/app/app_config.go)
and reported by the live chain.

## List of Module Accounts

| Name                     | Address                                          | Permissions        |
| :----------------------- | :----------------------------------------------- | :----------------- |
| `bonded_tokens_pool`     | `steem1fl48vsnmsdzcv85q5d2q4z5ajdha8yu3rwz25d`   | `burner` `staking` |
| `not_bonded_tokens_pool` | `steem1tygms3xhhs3yv487phx3dw4a95jn7t7lhw7mze`   | `burner` `staking` |
| `distribution`           | `steem1jv65s3grqf6v6jl3dp4t6c9t9rk99cd8320ey9`   | none               |
| `fee_collector`          | `steem17xpfvakm2amg962yls6f84z3kell8c5lxvg9x8`   | none               |
| `gov`                    | `steem10d07y265gmmuvt4z0w9aw880jnsr700jvhcqmf`   | `burner`           |
| `mint`                   | `steem1m3h30wlvsf8llruxtpukdvsy0km2kum87yva26`   | `minter`           |
| `evm`                    | `steem1vqu8rska6swzdmnhf90zuv0xmelej4lqm8w3ej`   | `minter` `burner`  |
| `erc20`                  | `steem1glht96kr2rseywuvhhay894qw7ekuc4qu3clyu`   | `minter` `burner`  |
| `feemarket`              | `steem1el68mjnzv87uurqks8u29tec0cj32970df00t5`   | none               |
| `transfer`               | `steem1yl6hdjhmkf37639730gffanpzndzdpmhc2av6e`   | `minter` `burner`  |
| `interchainaccounts`     | `steem1vlthgax23ca9syk7xgaz347xmf4nunef3aajp2`   | none               |
| `steembridge`            | `steem182s094rnyh6zx4xaw96dcw5ja9xx5qyxde8qv3`   | `minter` `burner`  |
| `steemblackhole`         | `steem10a2y3nc3kqn7cm2lhlkgfgt7du70rstwm0ul3x`   | `minter` `burner`  |
| `bridge_reward`          | `steem189zqgygvhf5j56st8698qa9nz6jjhu45d089kz`   | none               |

You can look any of them up on the [explorer](https://steemvmscan.com), or query them yourself:

```bash
# All module accounts
steemvmd query auth module-accounts --node https://rpc.steemvmscan.com:443

# One module account
steemvmd query auth module-account bridge_reward --node https://rpc.steemvmscan.com:443

# Over REST
curl -s https://api.steemvmscan.com/cosmos/auth/v1beta1/module_accounts
```

## What the SteemVM-specific accounts do

* **`steemblackhole`** is where the bridge mints and burns. When a deposit reaches the 2/3 attestation threshold,
  the bridge mints the gross amount into `steemblackhole` and, in the same transaction, sends the net amount to the
  depositor and the fee to `bridge_reward`. A bridge-out sends the net amount into `steemblackhole`, and so does the
  fee split with 25% of transaction fees. Its entire balance is burned in every `EndBlock`: it is the chain's only
  burn point. Automatic refunds of unpaid withdrawals are minted through it too. Users can't send to it (it is
  blocked like every module account); from v0.0.9 they burn by sending to `0x…dEaD` instead, which the same sweep
  empties into it (see [Fees and burn](fees-and-burn.md#burning-steem-yourself)).
* **`bridge_reward`** collects the 0.25% bridge fee (charged on deposits and bridge-outs, in the bridged denom).
  At the start of every block, the fee split (`SplitFees`) moves its whole balance into `fee_collector`,
  so it is paid 100% to stakers.
* **`steembridge`** is the bridge module's own account. It holds `minter` and `burner` permissions,
  but the bridge's minting and burning go through `steemblackhole`.
* **`fee_collector`** receives transaction fees. At the start of each block, 25% of its balance goes to the
  community pool, 25% to `steemblackhole` (burned), and the rest is distributed to validators and delegators.
* **`mint`** exists because x/mint is wired, but all inflation parameters are zero, so it never mints.

See [Fees, burn and supply](fees-and-burn.md) and [Gas and Fees](./concepts/gas-and-fees.md) for the full fee flow.

## Account Permissions

* The `burner` permission means this account has the permission to burn or destroy tokens.
* The `minter` permission means this account has permission to mint or create new tokens.
* The `staking` permission means this account has permission to stake tokens on behalf of its owner.

:::warning
Every module account is **blocked** in x/bank on SteemVM. You cannot send coins to a module account address,
and a precompile cannot pay one either. Do not use these addresses as recipients.
:::

## IBC Module Accounts

Additionally, there are module accounts associated with IBC transfers.
For each IBC transfer channel, there's an escrow account used to hold the transferred coins
when SteemVM is the source chain. No IBC channels are open on mainnet yet (see [IBC Channels](./ibc-channels.md)),
so no escrow account holds funds today.

Escrow addresses are derived from the first 20 bytes of the SHA256 checksum of the port and channel,
following [ADR 028](https://github.com/cosmos/cosmos-sdk/blob/main/docs/architecture/adr-028-public-key-addresses.md):

```go
// the version stays "ics20-1" so that escrow addresses never change, then a 0 byte, then "port/channel"
preImage := append([]byte("ics20-1"), 0)
preImage = append(preImage, []byte(portID + "/" + channelID)...)
addr := sha256.Sum256(preImage)[:20]

// example for channel-0
addr := sha256.Sum256([]byte("ics20-1\x00transfer/channel-0"))[:20]
```

This is the [`GetEscrowAddress` function of ibc-go](https://github.com/cosmos/ibc-go/blob/v11.2.0/modules/apps/transfer/types/keys.go).
The CLI computes it for you:

```bash
steemvmd query ibc-transfer escrow-address transfer channel-0
```

:::tip
**Note**: These escrow accounts are not listed by `steemvmd query auth module-accounts`.
That query only returns the module accounts registered in the app's module-account permissions,
which are set at compile time and cannot change at runtime.
:::
