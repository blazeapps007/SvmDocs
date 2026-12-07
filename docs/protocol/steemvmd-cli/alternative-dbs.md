---
sidebar_position: 5
---

# Alternative databases

A SteemVM node keeps two databases in its `data/` directory: the application state (the IAVL stores of all modules)
and CometBFT's own stores (blocks, state, transaction index). Both use [goleveldb](https://github.com/syndtr/goleveldb)
by default, and the SteemVM node templates keep that default.

## Backends in the standard build

`steemvmd` built with `make install` (and the published Docker images) uses no database build tags. In that build,
two persistent backends are available:

| Backend | Name in config | Notes |
| --- | --- | --- |
| goleveldb | `goleveldb` | Default. Used by the SteemVM templates. |
| PebbleDB | `pebbledb` | Built in to both `cosmos-db` (application state) and `cometbft-db` (CometBFT) without a build tag. |

RocksDB needs the `rocksdb` build tag, and BadgerDB, ClevelDB and BoltDB exist only on the CometBFT side behind their
own build tags. The `Makefile` sets none of these tags, so release binaries and images don't include those backends.
MemIAVL and VersionDB are not part of SteemVM's stack.

## Choosing the backend

Two settings choose the backend:

- `config.toml`: `db_backend`, used by CometBFT and, if the next setting is empty, by the application too;
- `app.toml`: `app-db-backend`, the application database only. Empty (the SteemVM default) means "same as
  `db_backend`".

To run a new node on PebbleDB:

```toml
# config.toml
db_backend = "pebbledb"
```

```toml
# app.toml
app-db-backend = "pebbledb"
```

:::warning
The backend is fixed when the database is created. Changing these settings on a node that already has data doesn't
convert it: the node would open an empty database. Switch only on a fresh home, then sync from genesis or with state
sync (`reset.sh` / `update.sh --resync` in the Docker setup). With Docker, edit `Instructions/config.toml` and
`Instructions/app.toml`, which are copied into a new node home.
:::

goleveldb remains the recommended choice: it is what the SteemVM templates ship.
