---
sidebar_position: 2
---

# Mainnet

SteemVM mainnet (Cosmos chain ID `SteemVM-Manaslu-81630`, EVM chain ID `81630`) is the only public SteemVM network.
There is no public testnet, so test locally first (see [Testnet](/develop/testnet)) and then deploy to mainnet. This
page covers how to connect and what to consider before real users transact with real funds on your dApp. Read
[Differences from Ethereum](/develop/differences-from-ethereum) before you port an existing dApp.

:::note
There is no faucet. Every STEEM on SteemVM was bridged in from the Steem blockchain, so to pay for gas you bridge a
small amount of STEEM from Steem first. See [Get STEEM](/develop/get-steem).
:::

## Connect to mainnet

Add SteemVM to MetaMask (or any EVM wallet) with these values. The network is also listed on
[Chainlist](https://chainlist.org/chain/81630), which can add it for you.

| Field                 | Value                                      |
| --------------------- | ------------------------------------------ |
| Network name          | SteemVM                                    |
| RPC URL               | `https://evm.steemvmscan.com`              |
| Chain ID              | `81630` (`0x13ede`)                        |
| Currency symbol       | `STEEM`                                    |
| Currency decimals     | `18`                                       |
| Block explorer URL    | `https://evmscan.steemvmscan.com`          |

Other public endpoints maintained by the SteemVM team:

| Endpoint                  | URL                               |
| ------------------------- | --------------------------------- |
| EVM JSON-RPC (WebSocket)  | `wss://evm-ws.steemvmscan.com`    |
| CometBFT RPC              | `https://rpc.steemvmscan.com`     |
| Cosmos REST (LCD)         | `https://api.steemvmscan.com`     |
| Cosmos explorer           | <https://steemvmscan.com>         |
| EVM explorer              | <https://evmscan.steemvmscan.com> |

The full list, including what is *not* offered publicly (gRPC), is on the [Networks](/develop/api/networks) page.
For heavy or production traffic, consider running your own node and pointing your dApp at its JSON-RPC
(`http://localhost:8545`).

## Deployment

You deploy contracts on mainnet through the [Ethereum JSON-RPC](/develop/smart-contracts), exactly as on any other EVM
chain: point Hardhat, Foundry, Remix or your script at `https://evm.steemvmscan.com` with chain ID `81630`. Contract
creation is permissionless. Before you do so, have a look at the following considerations.

### Security

Thoroughly test your smart contracts on a [local network](/develop/testnet) to ensure they operate as intended.
Comprehensive tests should cover all functions, error handling and edge cases.

Whenever possible, have the contract code audited to identify and eliminate potential vulnerabilities. This is
especially vital on mainnet, as the code is visible to everyone and any security flaw could result in substantial
losses. Learn about the common vulnerabilities and contract security practices.

Ensure proper management of contract ownership and consider a multisig owner for increased security. This keeps
deployment ownership within your team instead of with one person who might leave.

Last but not least, verify that any external libraries or dependencies used by the contract are up to date and secure.

### Contract upgradeability

Consider whether the contract will need to change in the future and implement an upgrade mechanism (for example a
proxy pattern) if needed. This lets you change the logic without moving users to a newly deployed contract.

### Costs

Evaluate the gas cost of deploying the contract and of executing its functions, so they stay affordable for end users.
On SteemVM gas is paid in STEEM (`asteem`, 18 decimals, so `1 gwei` = `10^9 asteem`). The minimum gas price is
1 gwei, and because blocks have no gas limit the EIP-1559 base fee stays at that floor. A transaction is charged for at
least half its gas limit, so don't send with a fixed, generous limit. See
[Gas and fees](/develop/smart-contracts/gas-and-fees) for details.

:::tip
From the v0.0.9 upgrade the Osaka hard fork rules apply, including EIP-7825: a single transaction can use at most
16,777,216 gas. Keep very large deployments and batch operations under that cap, and compile for the `prague` EVM
version so your bytecode runs on both sides of the upgrade.
:::

### Contract verification

Verify your contract source on the EVM explorer so users can read and interact with it. See
[Contract Verification](/develop/tools/contract-verifications).

### Contract documentation

Provide clear and comprehensive documentation for the contract, including its purpose, functions and potential risks.
This helps users understand how to use the contract and makes it easier for other developers to review and contribute
to the code.

## Token distribution

Your dApp might issue an ERC-20 token, e.g. to give token holders additional benefits. In this case, you will need to
decide how to distribute it.

### Reaching Steem users

SteemVM's users are Steem users. The name service links Steem usernames to SteemVM addresses, and contracts can resolve
a username to its linked address on-chain through the `steembridge` precompile (`resolveName`, `namesOf`). That lets
you, for example, distribute tokens to a list of Steem accounts. See
[Steem integration](/develop/smart-contracts/steem-integration).

### Token registration

SteemVM's `erc20` module lets an ERC-20 token also exist as a native Cosmos coin, so it can be held by Cosmos accounts
and sent over IBC. Registration is permissionless on SteemVM (`permissionless_registration = true`): any account can
register an ERC-20 contract with

```bash
steemvmd tx erc20 register-erc20 <contract-address> --from <key> --chain-id SteemVM-Manaslu-81630 \
  --gas auto --gas-adjustment 1.5 --gas-prices 1000000000asteem
```

See the [erc20 module](/protocol/modules/erc20) for how token pairs work. Bridged SBD is the first registered pair: the
`asbd` coin is also the ERC-20 at `0x0000000000000000000000000000000000000901`.

## Community

Make yourself heard in the Steem community and explain what value your dApp provides. Getting in touch with the
community to show how they can use, own or contribute to your project helps your dApp's visibility and may bring you
a community of users who want to improve it. Posting about your dApp on Steem itself reaches exactly the people who
hold STEEM.

For questions about the chain itself, bugs or proposals, use the
[SteemVM GitHub repository](https://github.com/blazeapps007/SteemVirtualMachine-EVM).
