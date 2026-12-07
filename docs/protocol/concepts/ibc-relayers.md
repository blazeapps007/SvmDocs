---
sidebar_position: 5
---

# IBC Relayers

Relayers read packets of data from one blockchain and deliver them to another, acting as a decentralized postal
service that lets two sovereign blockchains send messages to each other. The protocol they carry is the
[Inter-Blockchain Communication protocol](https://ibcprotocol.dev/) (IBC), which lets independent chains exchange
value, particularly tokens. Relayers are permissionless: anyone can run one, and they cannot forge packets, because
each chain verifies the other through a light client.

IBC has two layers. The transport, authentication and ordering layer (TAO) sets up **clients**, **connections** and
**channels**: a client is a light client of the other chain, a connection pairs two clients, and a channel carries
packets for one application between two modules. The application layer runs on top of TAO; the best-known
application is ICS-20 fungible token transfer. Relayers open clients, connections and channels, and then relay
packets and acknowledgements over them, updating the light clients as they go.

## IBC on SteemVM

SteemVM includes the IBC modules from ibc-go v11.2.0: IBC core, the `07-tendermint` and `06-solomachine` light
clients, ICS-20 `transfer`, and interchain accounts. Two EVM precompiles expose IBC to Solidity: `ics20` at
`0x0000000000000000000000000000000000000802` and `ics02` (light-client queries and updates) at
`0x0000000000000000000000000000000000000807`.

**No IBC clients, connections or channels have been opened on SteemVM mainnet yet**, so no relayer serves SteemVM
today and IBC transfers are not possible. STEEM and SBD come from Steem through the attestation-based
[Steem bridge](/protocol/modules/steembridge), which is not IBC: Steem is not a Cosmos chain and has no IBC light
client. See [IBC Channels](../ibc-channels.md) to check the current state.

Opening a path to another chain would take a relayer operator (for example with
[Hermes](https://hermes.informal.systems/) or the [Go relayer](https://github.com/cosmos/relayer)) creating
`07-tendermint` clients on both chains and then a connection and a `transfer` channel. Relayers pay transaction fees
on both chains, so on SteemVM they need STEEM for gas at the 1 gwei floor.
