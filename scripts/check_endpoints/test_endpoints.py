"""
This file contains the tests for the logic
that is extracting the available endpoints
from the Markdown file.
"""

import os
import sys

sys.path.append(os.path.dirname(__file__))

from endpoints import Endpoint, get_endpoint_from_line, get_endpoints


def test_get_endpoint_from_line_pass():
    assert get_endpoint_from_line(
        "| `https://evm.steemvmscan.com`                 | `Ethereum` `JSON-RPC`  | [SteemVM](https://github.com/blazeapps007/SteemVirtualMachine-EVM) | Pruned     |"
    ) == Endpoint(
        address="https://evm.steemvmscan.com",
        category="Ethereum JSON-RPC",
        provider="SteemVM"
    )


def test_get_endpoints_pass():
    mainnet, testnet = get_endpoints(os.path.join(os.path.dirname(__file__), "testdata/networks.mdx"))
    assert len(mainnet) > 0, "failed to get mainnet endpoints"
    assert len(testnet) == 0, "SteemVM has no public testnet endpoints"
