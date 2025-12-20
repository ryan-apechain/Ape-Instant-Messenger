import { http, createConfig } from "wagmi";
import { mainnet } from "wagmi/chains";
import { injected } from "wagmi/connectors";

// ApeChain configuration
export const apeChain = {
  id: 33139,
  name: "ApeChain",
  nativeCurrency: {
    decimals: 18,
    name: "ApeCoin",
    symbol: "APE",
  },
  rpcUrls: {
    default: { http: ["https://apechain.calderachain.xyz/http"] },
    public: { http: ["https://apechain.calderachain.xyz/http"] },
  },
  blockExplorers: {
    default: { name: "ApeChain Explorer", url: "https://apechain.calderaexplorer.xyz" },
  },
} as const;

export const wagmiConfig = createConfig({
  chains: [apeChain, mainnet],
  connectors: [
    injected({
      shimDisconnect: true,
    }),
  ],
  transports: {
    [apeChain.id]: http(),
    [mainnet.id]: http(),
  },
});
