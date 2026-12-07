---
sidebar_position: 12
---
# Transactions

A transaction is an action initiated by an account that changes the state of the blockchain.
Every transaction is broadcast to the network; a validator includes it in a block, every node executes it,
and the resulting state change is agreed on by consensus.

Processing a transaction consumes the network's computing resources, measured as "gas".
Users pay a fee for it, calculated from the gas the transaction needs and the gas price
(see [Gas and Fees](./gas-and-fees.md)).

A transaction must also be signed with the sender's private key, which proves that it comes from the sender and
was not forged (see [Signing](./signing.md)).

In short, once a signed transaction is submitted:

- A transaction hash is computed from it.
- It is broadcast to the network and added to the nodes' mempools of pending transactions.
- A validator includes it in a block. With CometBFT's instant finality, it is final as soon as that block is
  committed, about 6 seconds later.

For a more detailed explanation of the transaction lifecycle, see
[the Cosmos SDK documentation](https://docs.cosmos.network/sdk/v0.53/learn/beginner/tx-lifecycle).

The transaction hash is a unique identifier: use it to look up the transaction, its events and whether it succeeded,
for example on [steemvmscan.com](https://steemvmscan.com) or [evmscan.steemvmscan.com](https://evmscan.steemvmscan.com).

Transactions can fail for various reasons: the gas or fee may be too low, or the transaction may not be valid.
A widespread validation is that the sender is the transaction signer: if the sender address differs from the
signer's, the transaction fails even if the fee is sufficient.

## Transaction Types

SteemVM supports two transaction types:

1. Cosmos transactions
2. Ethereum transactions

This is possible because SteemVM is built with the [Cosmos SDK](https://docs.cosmos.network/)
and runs the [Ethereum Virtual Machine](https://ethereum.org/en/developers/docs/evm/) as a module.
Both kinds are paid in STEEM, signed by the same `eth_secp256k1` keys, and end up in the same blocks.

An important difference is that a Cosmos transaction can contain several messages, while an Ethereum transaction
does just one thing. To bring them together, SteemVM wraps each Ethereum transaction in a single
`MsgEthereumTx` message carried by a Cosmos transaction. All of the Ethereum transaction's data (signature, gas,
payload…) is inside that message.

### Cosmos Transactions

On Cosmos chains, a transaction is a set of messages (`sdk.Msg`) that trigger state changes in modules through
their Protobuf [Msg services](https://docs.cosmos.network/sdk/v0.53/build/building-modules/msg-services).
A Cosmos transaction can carry several messages, and each must be signed by the account(s) it requires.

A Cosmos transaction includes the following information:

- `Msgs`: an array of messages (`sdk.Msg`)
- `GasLimit`: the most gas the transaction may use
- `FeeAmount`: the fee the user pays
- `TimeoutHeight` or `TimeoutTimestamp`: until when the transaction is valid
- `Signatures`: the signatures of all signers
- `Memo`: a note or comment sent with the transaction

You send Cosmos transactions with `steemvmd` (or another Cosmos client). Examples on SteemVM:
bank sends, staking and governance, `steemvmd tx steembridge bridge-out` (needed for SBD) and `confirm-name`,
and the validators' bridge attestations and price votes.

SteemVM also enables the Cosmos SDK's **unordered transactions**: with `--unordered --timeout-duration <duration>`,
a transaction is protected against replay by its timeout instead of the account sequence, so several can be in
flight at once.

#### Fee-exempt Cosmos transactions

SteemVM's ante handler lets some Cosmos transactions ride at **zero fee**: a bonded validator's bridge attestations
(`MsgAttestDeposit`, `MsgAttestWithdrawalPayout`, `MsgSubmitNameRegistration`, up to 100 per validator per block)
and name confirmations (`MsgConfirmName` by the address being linked, up to 10 per address per block).
Every message of the transaction must qualify; otherwise the normal fee applies.
See [Gas and Fees](./gas-and-fees.md#fee-exempt-transactions).

### Ethereum Transactions

Ethereum transactions are actions initiated by EOAs (externally-owned accounts, controlled by a private key),
rather than internal contract calls. They are sent through the [JSON-RPC API](/develop/api/ethereum-json-rpc),
by wallets such as MetaMask or by tools such as ethers.js, Hardhat and Foundry.

There are several kinds of Ethereum transactions:

- regular transactions: transfers from one account to another
- contract deployment transactions: transactions without a `to` address, with the contract code in the `data` field
- contract executions: transactions that call a deployed contract (or a precompile), where `to` is its address

An Ethereum transaction includes the following information:

- `recipient`: the receiving address
- `signature`: the sender's signature
- `nonce`: the number of transactions sent by the account so far
- `value`: the amount of STEEM to transfer, in `asteem` (the equivalent of wei)
- `data`: arbitrary data, used to deploy a contract or call a contract method
- `gasLimit`: the most gas the transaction may use
- `maxPriorityFeePerGas`: the most the sender pays as a tip, per unit of gas
- `maxFeePerGas`: the most the sender pays in total (base fee + tip), per unit of gas

For more information on Ethereum transactions,
see [ethereum.org](https://ethereum.org/en/developers/docs/transactions/).

:::tip
**Note**: Unprotected legacy transactions (signed without a chain ID) are refused by SteemVM's JSON-RPC nodes.
See [Replay Protection](./replay-protection.md).
:::

When an Ethereum transaction reaches a node, it is wrapped in a `MsgEthereumTx` inside a Cosmos transaction marked
with the `ExtensionOptionsEthereumTx` extension option. SteemVM's ante handler routes such transactions to cosmos/evm's
Ethereum ante handler, which applies Ethereum's rules: the signature and EIP-155 chain ID, the nonce, the fee against
the EIP-1559 base fee, and the gas limit (at most 16,777,216 per transaction from release v0.0.9). Every other
transaction goes through SteemVM's Cosmos ante chain. A `MsgEthereumTx` cannot be smuggled inside another message
(authz, a governance proposal, an interchain account): from release v0.0.9 it only executes if the Ethereum ante
handler verified it for the same sender in the same transaction.

#### Ethereum Tx Type

SteemVM accepts these [EIP-2718](https://eips.ethereum.org/EIPS/eip-2718) transaction types:

1. **Legacy transactions** (type `0x0`), with an [EIP-155](https://eips.ethereum.org/EIPS/eip-155) chain ID:
the original transaction format with a single gas price.

2. **Access list transactions** (type `0x1`, [EIP-2930](https://eips.ethereum.org/EIPS/eip-2930)):
the sender lists the addresses and storage keys the transaction will access, which makes those accesses cheaper.

3. **Dynamic fee transactions** (type `0x2`, [EIP-1559](https://eips.ethereum.org/EIPS/eip-1559)):
the sender sets `maxFeePerGas` and `maxPriorityFeePerGas`. On SteemVM the base fee is 1 gwei and, unlike on Ethereum,
it is not burned by the EVM: the whole fee goes to the fee collector and is split between stakers, the community
pool and the burn.

4. **Set code transactions** (type `0x4`, [EIP-7702](https://eips.ethereum.org/EIPS/eip-7702)):
an EOA delegates its code to a contract, with at least one signed authorization.

Wallets pick the type automatically; MetaMask sends dynamic fee transactions.

### Interchain Transactions

Interchain transactions move assets or data between different blockchains.

SteemVM's main interchain path is the **Steem bridge**, which is attestation-based rather than IBC:
bonded validators watch Steem and attest deposits, withdrawal payouts and name registrations, and an event
resolves once validators with at least 2/3 of the bonded voting power have attested the same facts.
See the [steembridge module](/protocol/modules/steembridge).

SteemVM also includes the [IBC](https://ibcprotocol.dev/) modules, but no IBC channels have been opened on mainnet
yet (see [IBC Channels](../ibc-channels.md)). Once a channel exists, an IBC transfer is a Cosmos transaction
(or a call to the `ics20` precompile) sent on the source chain, which a relayer delivers to the destination chain.

## Transaction Receipts

A transaction receipt is what an Ethereum client returns as the result of a transaction
(`eth_getTransactionReceipt`): the transaction hash, its block, the gas used, the address of a deployed contract,
and the events (logs) the transaction emitted.

A receipt contains the following information:

- `transactionHash`: hash of the transaction.
- `transactionIndex`: position of the transaction in the block.
- `blockHash`: hash of the block that contains the transaction.
- `blockNumber`: number of the block that contains the transaction.
- `from`: address of the sender.
- `to`: address of the receiver; null for a contract creation transaction.
- `cumulativeGasUsed`: total gas used in the block up to and including this transaction.
- `effectiveGasPrice`: the base fee plus the tip actually paid per unit of gas.
- `gasUsed`: gas used by this transaction alone.
- `contractAddress`: address of the contract created, if the transaction was a contract creation; otherwise null.
- `logs`: array of log objects that the transaction generated.
- `logsBloom`: bloom filter for clients to quickly find related logs.
- `type`: the transaction type (`0x0` legacy, `0x1` access list, `0x2` dynamic fee, `0x4` set code).
- `status`: `1` (success) or `0` (failure).

Cosmos transactions have no Ethereum receipt. Query them by hash with `steemvmd query tx <hash>` or the REST endpoint
`/cosmos/tx/v1beta1/txs/{hash}`, which return the result code, gas used and events.
