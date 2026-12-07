# Smart Contracts

SteemVM runs a full Ethereum Virtual Machine (EVM), provided by [cosmos/evm](https://github.com/cosmos/evm),
next to the Cosmos SDK modules that run the Steem bridge. Anything you can deploy on Ethereum you can deploy
on SteemVM: the same [smart contracts](https://ethereum.org/en/smart-contracts/), written in the same
languages, deployed and called with the same tools (Remix, Hardhat, Foundry, ethers.js, viem, MetaMask) over the
standard [Ethereum JSON-RPC](../api/ethereum-json-rpc/index.md).

What is different is the money and what your contracts can reach:

- **Gas is paid in STEEM.** STEEM is the chain's native coin, bridged 1:1 from the Steem blockchain. Its base
  denomination `asteem` has 18 decimals, so in the EVM `1 asteem` is exactly `1 wei` and `1 STEEM` is
  `10^18` wei. Every STEEM on SteemVM was bridged in from Steem; there is no inflation.
- **SBD is an ERC-20.** Bridged SBD lives at a fixed address,
  `0x0000000000000000000000000000000000000901`. See [SBD ERC-20](./sbd-erc20/sbd-erc20.md).
- **Contracts can talk to Steem.** Precompiled contracts let a contract resolve Steem account names, bridge
  STEEM back to a Steem account, and read the validators' STEEM and SBD prices. See
  [Steem integration](./steem-integration.md) and [Precompiles](./precompiles/precompiles.md).

## Network parameters

| Parameter | Value |
| --- | --- |
| EVM chain ID | `81630` (`0x13ede`) |
| Public JSON-RPC (HTTPS) | `https://evm.steemvmscan.com` |
| Public JSON-RPC (WebSocket) | `wss://evm-ws.steemvmscan.com` |
| Your own node | `http://localhost:8545` (HTTP), `ws://localhost:8546` (WebSocket) |
| Currency symbol / decimals | `STEEM` / `18` |
| EVM explorer | [evmscan.steemvmscan.com](https://evmscan.steemvmscan.com) |
| Block time | about 6 seconds, final once committed (CometBFT) |

Use the WebSocket endpoint for `eth_subscribe` and other subscriptions.
SteemVM has no public testnet at this time: test on a [local network](../testnet/index.mdx) first, then deploy
to [mainnet](../mainnet.md).

## Gas and fees

- **Gas price floor: 1 gwei** (`1000000000 asteem`). The EIP-1559 base fee never goes below the feemarket's
  `min_gas_price` of 1 gwei. Blocks have no gas limit (`max_gas` is `-1`), so the base fee does not climb with
  load and in practice stays at 1 gwei. A transaction priced below the floor is rejected.
- **Per-transaction gas cap: 16,777,216 (2^24).** From release v0.0.9 the Osaka rules apply, including
  [EIP-7825](https://eips.ethereum.org/EIPS/eip-7825): a single transaction may use at most 16,777,216 gas.
  A deployment that needs more must be split, for example into libraries or a factory that deploys in
  several transactions.
- **Fee split.** Ordinary transaction fees go 50% to stakers, 25% to the community pool and 25% are burned.

At 1 gwei, a transaction that uses 1,000,000 gas costs 0.001 STEEM.

:::tip
**Note**: Mainnet launched on release v0.0.8 (cosmos/evm v0.7.3, Prague rules). Release v0.0.9
(cosmos/evm v0.7.5) turns on Osaka at its upgrade height: the 2^24 per-transaction gas cap, the `CLZ`
opcode, the new `MODEXP` bounds and pricing, and the `P256VERIFY` precompile at `0x0100` as go-ethereum
implements it. Keep each transaction under the cap so it works both before and after the upgrade.
:::

Nodes run with the shipped `app.toml` (`allow-unprotected-txs = false`) only accept replay-protected
([EIP-155](https://eips.ethereum.org/EIPS/eip-155)) transactions. Current wallets and frameworks sign this
way when they know the chain ID, so set chain ID `81630` in your configuration.

## Deploy with Remix

1. Add SteemVM to MetaMask (see [Connect to SteemVM mainnet](../mainnet.md)) and fund the account with
   STEEM (see [Get STEEM](../get-steem/index.mdx)).
2. Open [Remix](https://remix.ethereum.org), write or load your contract and compile it.
3. In *Deploy & run transactions*, pick **Injected Provider - MetaMask** as the environment, with MetaMask
   switched to SteemVM (chain ID 81630).
4. Deploy and confirm in MetaMask. The contract shows up on
   [evmscan.steemvmscan.com](https://evmscan.steemvmscan.com).

## Deploy with Hardhat

```js
// hardhat.config.js
require("@nomicfoundation/hardhat-toolbox");

module.exports = {
  solidity: "0.8.28",
  networks: {
    steemvm: {
      url: "https://evm.steemvmscan.com", // or http://localhost:8545 for your own node
      chainId: 81630,
      accounts: [process.env.PRIVATE_KEY],
    },
  },
};
```

```bash
npx hardhat run scripts/deploy.js --network steemvm
```

## Deploy with Foundry

```bash
# Should print 81630
cast chain-id --rpc-url https://evm.steemvmscan.com

forge create src/Counter.sol:Counter \
  --rpc-url https://evm.steemvmscan.com \
  --private-key $PRIVATE_KEY \
  --broadcast

# Native STEEM balance, in ether units (STEEM)
cast balance 0xYourAddress --rpc-url https://evm.steemvmscan.com --ether
```

## Accounts and addresses

SteemVM accounts use `eth_secp256k1` keys (BIP44 coin type 60, path `m/44'/60'/0'/0/0`), the same keys as
Ethereum. Every account has two spellings of the same 20 bytes: the `0x…` address your contracts see and a
`steem1…` bech32 address used by Cosmos tools. A contract can convert between them with the
[bech32 precompile](./list-precompiles.md) at `0x0000000000000000000000000000000000000400`.

## Precompiles

Precompiles are contracts built into the chain at fixed addresses. Besides Ethereum's own (`ecRecover`,
`SHA256`, `MODEXP`, the BN254 and BLAKE2 ones, ...), SteemVM ships stateful precompiles from cosmos/evm for
staking, distribution, governance, bank, slashing and IBC, and its own for the Steem bridge, the name service
and the price feed. Stateful precompiles can change chain state (for example `delegate` or `bridgeOut`), not
just read it. See the [list of precompiles](./list-precompiles.md) and the
[precompile reference](./precompiles/precompiles.md).

## Oracles

The validators run an on-chain price feed for STEEM and SBD. Contracts read it through the `oracledata`
precompile at `0x0000000000000000000000000000000000000902`. See [Oracles](../oracles/index.md) and
[`oracledata`](./precompiles/oracledata.md).

## Explore and verify

Use the [block explorers](../block-explorers/index.md) to look at transactions, logs and contracts:
[evmscan.steemvmscan.com](https://evmscan.steemvmscan.com) for EVM activity and
[steemvmscan.com](https://steemvmscan.com) for Cosmos transactions. To publish your source code next to the
bytecode, see [contract verification](../tools/contract-verifications.md).
