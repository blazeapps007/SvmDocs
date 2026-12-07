---
sidebar_position: 5
---

# IBC Channels

IBC channels are a key component of the Inter-Blockchain Communication (IBC) protocol used in the Cosmos ecosystem.
IBC channels enable communication between different chains, allowing the transfer of tokens and data between them.
Each IBC channel has a unique identifier, the channel ID, which is used to specify the source and destination
of a transfer.

## Status on SteemVM mainnet

SteemVM ships the IBC modules (ibc-go v11.2.0): IBC core with the `07-tendermint` and `06-solomachine` light clients,
ICS-20 token `transfer`, and interchain accounts (controller and host). ICS-20 sending and receiving are enabled
in the module parameters.

**However, no IBC light clients, connections or channels have been opened on mainnet.** The only connection is the
built-in `09-localhost` loopback, which every ibc-go chain has. Until a relayer opens a client, connection and
channel to another chain, IBC transfers to or from SteemVM are not possible. STEEM and SBD reach SteemVM through
the [Steem bridge](/protocol/modules/steembridge), not through IBC.

You can check the current state yourself against the public REST endpoint:

```bash
# Channels (empty on mainnet today)
curl -s https://api.steemvmscan.com/ibc/core/channel/v1/channels

# Light clients (empty on mainnet today)
curl -s https://api.steemvmscan.com/ibc/core/client/v1/client_states

# Connections (only connection-localhost today)
curl -s https://api.steemvmscan.com/ibc/core/connection/v1/connections
```

Or with the CLI:

```bash
steemvmd query ibc channel channels --node https://rpc.steemvmscan.com:443
steemvmd query ibc client states --node https://rpc.steemvmscan.com:443
```

:::tip
When channels are opened, they will be listed here with their counterparty chains.
Channel IDs depend on which relayers create them, so always double-check the channel ID before making a transfer.
:::
