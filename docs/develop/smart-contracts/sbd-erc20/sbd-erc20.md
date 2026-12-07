---
sidebar_position: 1
---

# SBD ERC-20

SBD (Steem Backed Dollars) bridged from Steem is available in the EVM as a standard ERC-20 token at a fixed
address:

```text
0x0000000000000000000000000000000000000901
```

| Property | Value |
| --- | --- |
| Address | `0x0000000000000000000000000000000000000901` |
| `name()` / `symbol()` | `SBD` / `SBD` |
| `decimals()` | `18` |
| Cosmos denomination | `asbd` (display `sbd`, `1 SBD = 10^18 asbd`) |
| Backing | SBD held by `@svm.bank` on Steem, 1:1 |

Add it to MetaMask as a custom token with this address. It shows up on
[evmscan.steemvmscan.com](https://evmscan.steemvmscan.com) like any other token.

## One token, two views

The SBD ERC-20 is not a separate contract holding wrapped coins. It is a *dynamic precompile* that cosmos/evm's
`x/erc20` module creates for a registered token pair (single token representation). SteemVM registers the pair
`asbd` ↔ `0x…0901` at genesis
([`app/register_sbd.go`](https://github.com/blazeapps007/SteemVirtualMachine-EVM/blob/release/v0.0.9/app/register_sbd.go)),
owned by the module (`OWNER_MODULE`).

So the ERC-20 balance **is** the account's `asbd` bank balance:

- `balanceOf(0xabc…)` returns the same number as `steemvmd query bank balances steem1…` for `asbd`.
- `transfer` and `transferFrom` move `asbd` in the bank module, and a Cosmos `bank send` of `asbd` changes
  `balanceOf`. There is nothing to convert or wrap.
- `totalSupply()` is the bank supply of `asbd`.

It supports the standard ERC-20 methods `name`, `symbol`, `decimals`, `totalSupply`, `balanceOf`,
`allowance`, `approve`, `transfer` and `transferFrom`, with the `Transfer` and `Approval` events. Any standard
ERC-20 ABI (OpenZeppelin's `IERC20`, ethers.js, viem) works, and so do contracts that accept ERC-20s, such
as DEXes and vaults.

```solidity
// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import "@openzeppelin/contracts/token/ERC20/IERC20.sol";

contract SbdTip {
    IERC20 constant SBD = IERC20(0x0000000000000000000000000000000000000901);

    /// @dev Pull 1 SBD from the caller (after they approve this contract) and pass it on.
    function tip(address to) external {
        require(SBD.transferFrom(msg.sender, to, 1e18), "transfer failed");
    }
}
```

```bash
cast call 0x0000000000000000000000000000000000000901 \
  "balanceOf(address)(uint256)" 0xYourAddress \
  --rpc-url https://evm.steemvmscan.com
```

STEEM itself has no ERC-20 at all: it is the EVM's native coin, so you send it as `msg.value` and read it
with `address.balance`.

## Bridge SBD in

1. On Steem, send SBD to **`svm.bank`** with your SteemVM address as the memo: either the `0x…` address or
   `svm-deposit 0x…` (a `steem1…` address also works).
2. Validators attest the transfer. Once validators with at least 2/3 of the bonded stake have confirmed it,
   the chain mints the same amount of `asbd` to your address, less the 0.25% bridge fee, which goes to
   stakers. The fee is rounded down to whole milli-SBD: 1.000 SBD on Steem pays a fee of 0.002 SBD and
   becomes `998000000000000000` asbd (0.998 SBD).
3. The balance appears at once in `balanceOf` on `0x…0901`.

SBD transfers are always treated as deposits, whatever the memo says (there is no name registration with SBD).
A memo that is not a valid address cannot be credited. A deposit that does not reach the confirmation
threshold within 50400 blocks (about 3.5 days) expires.

## Bridge SBD out

The `bridgeOut` method of the [steembridge precompile](../precompiles/steembridge.md) only handles STEEM.
Bridge SBD back to Steem with the Cosmos transaction `steemvmd tx steembridge bridge-out`, choosing the asset
`BRIDGE_ASSET_SBD`:

```bash
steemvmd tx steembridge bridge-out <steem-account> <amount-asbd> "<memo>" BRIDGE_ASSET_SBD \
  --from <key> --chain-id SteemVM-Manaslu-81630 \
  --node https://rpc.steemvmscan.com:443 \
  --gas auto --gas-adjustment 1.5 --gas-prices 1000000000asteem -y
```

- `<amount-asbd>` is in `asbd` and must be a whole number of milli-SBD (a multiple of `10^15`). For 10 SBD,
  use `10000000000000000000`. The argument is named `amount-asteem` in the CLI help for historical reasons.
- The memo travels unchanged to Steem: at most 256 bytes, no control characters.
- The destination can't be `svm.bank`.
- The transaction fee is paid in STEEM, so the account also needs a little STEEM for gas.
- The same key works in MetaMask and in `steemvmd` (coin type 60, path `m/44'/60'/0'/0/0`): restore your
  MetaMask recovery phrase with `steemvmd keys add <key> --recover --key-type eth_secp256k1`.

The chain burns the SBD, sends 0.25% to stakers and records a withdrawal. The validators' multisig pays it
from `svm.bank` on Steem and then attests the payout. If no payout is attested within 50400 blocks (about
3.5 days), the chain refunds the net amount automatically. Follow it with
`steemvmd query steembridge get-withdrawal <id>`. The chain never lets more SBD out than was bridged in.

A contract cannot bridge SBD out by itself, since there is no EVM method for it. It can send SBD to an
account that then bridges out with the CLI.

## Related

- [Steem integration](../steem-integration.md): the bridge and name service from contracts
- [steembridge module](/protocol/modules/steembridge)
- [erc20 module](/protocol/modules/erc20)
- [`docs/CLI_REFERENCE.md`](https://github.com/blazeapps007/SteemVirtualMachine-EVM/blob/release/v0.0.9/docs/CLI_REFERENCE.md)
  in the SteemVM repository
