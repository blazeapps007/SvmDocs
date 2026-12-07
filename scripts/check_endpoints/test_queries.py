"""
This file contains the tests for the endpoint queries.
"""

import os
import sys

sys.path.append(os.path.dirname(__file__))

from .endpoints import Endpoint
from .queries import query_endpoint


def test_query_json_rpc():
	assert query_endpoint(Endpoint(
		address="https://evm.steemvmscan.com",
		category="Ethereum JSON-RPC",
		provider="SteemVM"
	)) is True, "expected successful JSON-RPC call"


def test_query_cosmos_rest():
	assert query_endpoint(Endpoint(
		address="https://api.steemvmscan.com",
		category="Cosmos REST",
		provider="SteemVM"
	)) is True, "expected successful Cosmos REST call"


def test_query_cometbft_rpc():
	assert query_endpoint(Endpoint(
		address="https://rpc.steemvmscan.com",
		category="CometBFT RPC",
		provider="SteemVM"
	)) is True, "expected successful CometBFT RPC call"
