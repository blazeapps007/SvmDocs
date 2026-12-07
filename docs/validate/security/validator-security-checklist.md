---
sidebar_position: 3
---

# Validator Security Checklist

Find below a security checklist survey to go through the security measures of a SteemVM validator.
Conduct the survey on your hosting provider and node setup, and compare your result with the best practice suggested
below.

## General Controls of Hosting Data Centre

| Controls Category | Description of Best Practice    |
|-------------------|---------------------------------|
| Data Center       | Redundant Power                 |
| Data Center       | Redundant Cooling               |
| Data Center       | Redundant Networking            |
| Data Center       | Physical Cage/Gated Access      |
| Data Center       | Remote Alerting Security Camera |

## Node Setup

| Controls Category                | Description of Best Practice |
| -------------------------------- | ---------------------------- |
| General System Security          | Operating system appropriately patched. Kernel is updated to latest stable version. |
| General System Security          | Auto-updates for the operating system are configured (e.g. unattended-upgrades, dnf-automatic). |
| General System Security          | Security framework enabled and enforcing. SELinux / AppArmor enabled. |
| General System Security          | No insecure and unnecessary services installed (e.g. telnet, rsh, inetd). |
| General System Security          | Only root permissions on core system files. |
| File Directory Security          | The node home `~/.steemvm` (consensus key, node key, `keyring-test`) is accessible by its owner only. |
| File Directory Security          | `oracle/.env` (validator key, Steem active key) and `validator-mnemonic.txt` are mode 600, never committed to git, and the mnemonic is backed up offline and removed from the server. |
| Key Management                   | Only the Steem **active** key is on the server. No Steem owner key, posting key or master password anywhere in the deployment. |
| Key Management                   | `priv_validator_key.json` is backed up offline, and exists on exactly one running node. |
| Key Management                   | Set up a [CometBFT KMS](./tendermint-kms) with an HSM or equivalent service to replace the static consensus key file. |
| Binary Configuration             | The node runs the release image or a `make install` build of the release branch, under cosmovisor. `docker-compose.yml` image tags are kept as shipped (no image pins in the repo-root `.env`). |
| Binary Configuration             | `config.toml` keeps `[mempool] type = "app"` and `app.toml` keeps `minimum-gas-prices = "1000000000asteem"`, as in the shipped templates. |
| Oracle                           | Exactly one oracle client runs for the validator, its `svm.bank` signer is enabled, and its `oracle-data` volume is persistent. |
| Oracle                           | The validator account holds liquid STEEM for price-feed gas, and the Steem account has Resource Credits for signer votes. |
| Account Security & Remote Access | Password policies are enforced: no blank passwords, weak passwords not allowed. |
| Account Security & Remote Access | SSH: PermitRootLogin `no`; PasswordAuthentication `no`; ChallengeResponseAuthentication `no`; AllowUsers / AllowGroups limited to the necessary users and groups. |
| Networking                       | Host-based (e.g. ufw, iptables) or cloud-based firewall is enabled. Remote management ports (e.g. SSH, TCP 22) are exposed only to selected IPs. TCP `26656` (p2p) is the only port open to the internet. |
| Networking                       | RPC (`26657`), REST (`1317`), gRPC (`9090`) and EVM JSON-RPC (`8545`/`8546`) stay bound to `127.0.0.1`, as in the shipped `docker-compose.yml`. Public endpoints are served from a separate full node behind a TLS reverse proxy, never from the validator. |
| Networking                       | Intrusion Detection / Prevention System (e.g. Fail2Ban) is installed and enforcing. |
| Networking                       | A sentry node architecture protects the validator node, with firewall rules restricting direct internet access to it. |
| Redundancy                       | A hot standby node is set up with the same configuration as the main node, **without** the consensus key loaded. |
| Redundancy                       | System monitoring and alerting is set up for: missed blocks, jailing, oracle container restarts and errors, oracle scan lag, disk space. |
| DDoS                             | The validator is set up in accordance with the sentry architecture. See the [detailed description](https://forum.cosmos.network/t/sentry-node-architecture-overview/454). |
