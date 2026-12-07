---
sidebar_position: 11
---

# Tokens

## The STEEM Token

STEEM is SteemVM's native token. It is used for gas on the EVM and for Cosmos transaction fees, for staking (securing
the Proof-of-Stake chain), for governance deposits and votes, and it is the token in which staking rewards are paid.

STEEM on SteemVM **is** Steem's STEEM, bridged 1:1: every STEEM on SteemVM was sent to the `svm.bank` gateway on the
Steem blockchain and minted on SteemVM after the validators attested it. Bridging out burns it on SteemVM and pays it
from `svm.bank` on Steem.

SteemVM uses [atto](https://en.wikipedia.org/wiki/Atto-) STEEM as the base denomination, to match Ethereum's 18
decimals:

`1 STEEM = 10^18 asteem`

This matches the Ethereum denomination of:

`1 ETH = 10^18 wei`

Steem itself counts STEEM with 3 decimals (milli-STEEM). The bridge converts by a factor of 10^15:
`1.000 STEEM` on Steem becomes `1000000000000000000asteem` on SteemVM (before the 0.25% bridge fee).

| Denomination | Exponent | Where you see it |
| :-- | :-- | :-- |
| `asteem` | 0 | base denom: balances in the CLI and REST, fees (`--gas-prices 1000000000asteem`) |
| `steem` | 18 | display denom: wallets and explorers show STEEM |

`asteem` is the EVM's native denomination, so `eth_getBalance`, `msg.value` and plain transfers in MetaMask all work
with STEEM directly, like ETH on Ethereum. It needs no ERC-20 wrapper.

### No inflation

SteemVM mints no new STEEM. The x/mint module is present but all its inflation parameters are zero.
The STEEM supply changes only through the bridge:

* it **grows** when deposits from Steem are minted (and when unpaid withdrawals are refunded), and
* it **shrinks** when users bridge out, and when the 25% of transaction fees reserved for burning is burned.

So the STEEM on SteemVM is always backed by STEEM held in `svm.bank` on Steem. The genesis allocation was funded on
Steem before launch too. The chain also refuses any bridge-out that would take out more of an asset than was bridged
in. You can compare the supply and the `svm.bank` reserves on [svmapp.com](https://svmapp.com):

```bash
steemvmd query bank total-supply --node https://rpc.steemvmscan.com:443
```

## SBD

SBD (Steem Backed Dollars) is bridged the same way as STEEM, with the base denomination `asbd`
(`1 SBD = 10^18 asbd`, display denom `sbd`). SBD has two faces on SteemVM:

* a **Cosmos coin**, `asbd`, in bank balances, and
* an **ERC-20 token** at `0x0000000000000000000000000000000000000901` (symbol `SBD`, 18 decimals), so wallets and
  contracts can hold and transfer it like any other ERC-20.

Both are the same balance: the ERC-20 is a precompile registered through cosmos/evm's x/erc20 module
("single token representation"), and its `balanceOf` reads the account's `asbd` bank balance.
Nothing has to be converted. See [SBD ERC-20](/develop/smart-contracts/sbd-erc20).

SBD is bridged out with `steemvmd tx steembridge bridge-out`; the steembridge precompile's `bridgeOut` handles STEEM
only.

## Cosmos Coins

Accounts hold Cosmos coins (`asteem`, `asbd`) in their bank balance. They are used for staking, governance deposits,
fees, transfers and, once IBC channels exist, IBC transfers. No IBC channels are open on SteemVM yet
(see [IBC Channels](../ibc-channels.md)).

## EVM Tokens

SteemVM supports ERC-20 tokens and the other token standards (ERC-721, ERC-1155) natively, as any EVM does.
Anyone can deploy them. An ERC-20 can also be registered with the x/erc20 module (`steemvmd tx erc20 register-erc20`,
which is permissionless) to get a Cosmos coin representation, but no tokens other than SBD are registered today.
