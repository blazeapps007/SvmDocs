import Swal from "sweetalert2";

// SteemVM mainnet, as listed in the Keplr chain registry
// (cosmos/SteemVM-Manaslu.json).
export const chainConfig = {
  stakeCurrency: {
    coinDenom: "STEEM",
    coinMinimalDenom: "asteem",
    coinDecimals: 18,
    coinGeckoId: "steem",
  },
  bech32Config: {
    bech32PrefixAccAddr: "steem",
    bech32PrefixAccPub: "steempub",
    bech32PrefixValAddr: "steemvaloper",
    bech32PrefixValPub: "steemvaloperpub",
    bech32PrefixConsAddr: "steemvalcons",
    bech32PrefixConsPub: "steemvalconspub",
  },
  currencies: [
    {
      coinDenom: "STEEM",
      coinMinimalDenom: "asteem",
      coinDecimals: 18,
      coinGeckoId: "steem",
    },
    {
      coinDenom: "SBD",
      coinMinimalDenom: "asbd",
      coinDecimals: 18,
      coinGeckoId: "steem-dollars",
    },
  ],
  feeCurrencies: [
    {
      coinDenom: "STEEM",
      coinMinimalDenom: "asteem",
      coinDecimals: 18,
      coinGeckoId: "steem",
      gasPriceStep: {
        low: 1000000000,
        average: 1250000000,
        high: 1500000000,
      },
    },
  ],
  bip44: {
    coinType: 60,
  },
  chainId: "SteemVM-Manaslu-81630",
  chainName: "SteemVM",
  rpc: "https://rpc.steemvmscan.com",
  rest: "https://api.steemvmscan.com",
  evm: {
    chainId: 81630,
    rpc: "https://evm.steemvmscan.com",
  },
  features: ["eth-address-gen", "eth-key-sign", "eth-secp256k1-cosmos"],
};

export const handler = async () => {
  if (window.keplr) {
    try {
      await window.keplr.enable(chainConfig.chainId);
      Swal.fire({
        title: "Note",
        text: `${chainConfig.chainName} (${chainConfig.chainId}) is already added to Keplr`,
        icon: "info",
        confirmButtonText: "Awesome",
      });
    } catch (e) {
      try {
        await window.keplr.experimentalSuggestChain(chainConfig);
        await window.keplr.enable(chainConfig.chainId);
      } catch (e2) {
        Swal.fire({
          title: "Error",
          text: e2?.message,
          icon: "error",
          confirmButtonText: "Ok",
        });
      }
    }
  } else {
    Swal.fire({
      title: "Error",
      text: "Keplr Wallet Extension could not be found. Please check browser compatibility or try again later.",
      icon: "error",
      confirmButtonText: "Ok",
    });
  }
};
