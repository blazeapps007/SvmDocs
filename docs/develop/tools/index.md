# Other Tools

Tools play a crucial role in blockchain development as they help streamline the development process and make it easier
for developers to build and deploy decentralized applications (dApps). SteemVM runs a standard EVM behind a standard
Ethereum JSON-RPC, so the usual Ethereum tooling works with it unchanged. You only need the network details:
EVM chain ID `81630` and RPC URL `https://evm.steemvmscan.com` (or your own node). Compile for the `prague` EVM
version until mainnet has passed the v0.0.9 upgrade. The most useful tools are:

- [Tools and Plugins](./tools-plugins.md): smart contract languages and frameworks, development environments and
contract libraries that work with SteemVM, such as Remix, Hardhat, Foundry and OpenZeppelin.
- [Client Integration](./client-integrations.md): libraries for talking to SteemVM from your frontend or backend:
ethers.js, viem or web3.js for the EVM side, and how to sign Cosmos transactions with SteemVM's `eth_secp256k1` keys.
- [Contract Verifications](./contract-verifications.md): publishing and verifying your contract's source code on the
SteemVM EVM explorer, from the web UI, Hardhat or Foundry. Verified source increases transparency and lets users read
and interact with your contract directly in the explorer.

For an end-to-end example with Foundry, see the
[deploy and verify tutorial](/develop/smart-contracts/tutorial-deploy-verify).
