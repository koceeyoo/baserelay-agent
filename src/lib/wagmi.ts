import { createConfig, http } from 'wagmi';
import { baseSepolia } from 'wagmi/chains';
import { injected } from 'wagmi/connectors';

export const wagmiConfig = createConfig({
  chains: [baseSepolia],
  connectors: [injected()],
  transports: {
    [baseSepolia.id]: http('https://sepolia.base.org'),
  },
});

export const BASE_SEPOLIA_RPC = 'https://sepolia.base.org';
export const EXPLORER = 'https://sepolia.basescan.org';
