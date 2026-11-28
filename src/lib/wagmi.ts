import { createConfig, http } from 'wagmi';
import { baseSepolia, bscTestnet, opBNBTestnet, inkSepolia, celoSepolia } from 'wagmi/chains';
import { injected } from 'wagmi/connectors';

// One wagmi config covering every chain BaseRelay is deployed on.
// Read traffic uses each deployment's RPC from deployments.json; these
// transports are what the connected wallet writes through.
export const wagmiConfig = createConfig({
  chains: [baseSepolia, bscTestnet, opBNBTestnet, inkSepolia, celoSepolia],
  connectors: [injected()],
  transports: {
    [baseSepolia.id]: http('https://base-sepolia-rpc.publicnode.com'),
    [bscTestnet.id]: http('https://bsc-testnet-rpc.publicnode.com'),
    [opBNBTestnet.id]: http('https://opbnb-testnet-rpc.publicnode.com'),
    [inkSepolia.id]: http('https://rpc-gel-sepolia.inkonchain.com'),
    [celoSepolia.id]: http('https://forno.celo-sepolia.celo-testnet.org'),
  },
});
