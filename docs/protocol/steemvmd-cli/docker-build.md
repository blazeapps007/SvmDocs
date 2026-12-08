---
sidebar_position: 2
---

# Working with Docker

Docker is the standard way to run a SteemVM node. The SteemVM team publishes ready-made images, and the repository's
`docker-compose.yml` runs the node (and, optionally, one oracle client) from them. You can also build the images
yourself from the repository's `Dockerfile`, or use `Dockerfile.build` to compile and generate code in a container
without touching a running node.

## Prerequisites

- [Install Docker](https://docs.docker.com/get-docker/) with the Docker Compose plugin

## General Setup

Clone the SteemVM repository and check out the release branch you want to run or build:

```bash
git clone https://github.com/blazeapps007/SteemVirtualMachine-EVM.git
cd SteemVirtualMachine-EVM
git checkout release/v0.0.9
```

## Published images

| Image | Contents |
| --- | --- |
| `steemblazer/steemvmd:<version>` | `steemvmd` and cosmovisor, built with `make install` |
| `steemblazer/steemvm-oracle-go:<version>` | Go oracle client |
| `steemblazer/steemvm-oracle-python:<version>` | Python oracle client |
| `steemblazer/steemvm-oracle-js:<version>` | JavaScript oracle client |

Images are tagged with the release version. Mainnet runs `steemblazer/steemvmd:v0.0.8`. `v0.0.9` is published ahead
of the planned v0.0.9 upgrade, which still has to pass governance (it will be proposed as proposal #3). The oracle
images are `v0.0.9`: a release's oracle works with the chain both before and after its upgrade.

Check the binary in an image:

```bash
docker run --rm --entrypoint /root/go/bin/steemvmd steemblazer/steemvmd:v0.0.8 version
```

## Running a node with Docker Compose

From the repository root:

```bash
docker compose up -d
docker compose logs -f
```

The `steemvm` service:

- uses `${STEEMVM_IMAGE:-steemblazer/steemvmd:v0.0.8}`, and builds it from `./Dockerfile` if the image can't be
  pulled;
- bind-mounts your real node home, `${STEEMVM_HOME:-$HOME/.steemvm}`, at `/root/.steemvm`, and the repository at
  `/workspace`;
- runs the node under cosmovisor (`DAEMON_NAME=steemvmd`, `DAEMON_HOME=/root/.steemvm`,
  `DAEMON_RESTART_AFTER_UPGRADE=true`, `DAEMON_ALLOW_DOWNLOAD_BINARIES=false`);
- publishes P2P (`26656`) to the world and everything else on `127.0.0.1` only: EVM JSON-RPC `8545`, EVM WebSocket
  `8546`, CometBFT RPC `26657`, REST `1317` and gRPC `9090`.

To run a different image once, set it on the command line instead of pinning it in the repository's `.env`:

```bash
STEEMVM_IMAGE=you/steemvmd:tag docker compose up -d steemvm
```

On first start, the image's `docker-entrypoint.sh`:

1. copies `Instructions/app.toml.example` and `config.toml.example` to `Instructions/app.toml` and `config.toml` if
   they don't exist;
2. if the node home has no `priv_validator_key.json`, runs `steemvmd init` and installs `Instructions/genesis.json`
   (or a genesis staged in the home beforehand), `app.toml`, `config.toml` and `client.toml`;
3. places the image's `steemvmd` in `cosmovisor/genesis/bin` and stages it again under
   `cosmovisor/upgrades/v<version>/bin`;
4. starts `cosmovisor run start` with JSON-RPC (`eth,net,web3,txpool,debug`), the tx indexer, gRPC, gRPC-web and the
   REST API enabled.

A node that already has chain state keeps running its current binary when the image is a newer version: the new
binary is only staged, and cosmovisor switches to it at the upgrade height. Running it early would halt the node with
`BINARY UPDATED BEFORE TRIGGER`. `update.sh` stages the image named after the chain's scheduled upgrade plan for you.

Oracle clients are separate services behind Compose profiles. Run exactly one of them:

```bash
docker compose --profile go up -d      # or --profile python / --profile js
```

See [Run the oracle client](/validate/oracle).

## Building A Docker Image Containing The Binary

To build the node image yourself, step into the cloned repository and run:

```bash
docker build -t <namespace>/steemvmd:<tag> .
```

The `Makefile` wraps the same command (`make docker-build`, `make docker-push`); set `DOCKER_IMAGE` to your
namespace, e.g. `make docker-build DOCKER_IMAGE=you/steemvmd`. The tag defaults to the `Makefile`'s `VERSION`.

The `Dockerfile` is a multi-stage build:

- the builder stage (`golang:1.26.11-trixie`, `CGO_ENABLED=1`) runs `make install`, so the binary carries the fixed
  release version, and builds cosmovisor `v1.7.3` against current `golang.org/x/crypto`, `x/net` and gRPC releases;
- the final stage (`debian:trixie-slim`) contains `/root/go/bin/steemvmd`, `/root/go/bin/cosmovisor` and the
  entrypoint script.

## Building The Binary With Docker

`Dockerfile.build` is a build and code-generation toolchain image (Go, `gcc`/`make` for CGO, and Ignite CLI). It is
not a node. Use it to regenerate protobuf code, compile or test in isolation, without touching a running validator.
Run it with the repository bind-mounted, so the output lands on your host:

```bash
docker build -t steemvm-build - < Dockerfile.build
docker run --rm -v "$PWD":/workspace -w /workspace steemvm-build \
  bash -c 'make proto-gen && go build ./... && go test ./x/oracle/...'
```

Pin the Ignite version for reproducible code generation with `--build-arg IGNITE_VERSION=<version>`.

:::note
Release binaries and images target **linux/amd64**. `steemvmd` needs CGO, so it can't be cross-compiled: build on the
platform it will run on.
:::

----

Now that you have built the `steemvmd` binary, either for local use or in a Docker container, you'll find
information to run a node instance in the following section on [setting up a local network](./single-node.mdx).
