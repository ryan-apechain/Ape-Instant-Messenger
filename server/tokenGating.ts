import { createPublicClient, http, Address, parseAbi, formatUnits } from 'viem';

const APECHAIN_RPC = "https://apechain.calderachain.xyz/http";

const publicClient = createPublicClient({
  transport: http(APECHAIN_RPC),
});

const ERC20_ABI = parseAbi([
  'function balanceOf(address owner) view returns (uint256)',
  'function name() view returns (string)',
  'function symbol() view returns (string)',
  'function decimals() view returns (uint8)',
]);

const ERC721_ABI = parseAbi([
  'function balanceOf(address owner) view returns (uint256)',
  'function ownerOf(uint256 tokenId) view returns (address)',
  'function name() view returns (string)',
  'function symbol() view returns (string)',
]);

const ERC1155_ABI = parseAbi([
  'function balanceOf(address account, uint256 id) view returns (uint256)',
  'function uri(uint256 id) view returns (string)',
]);

export type TokenStandard = 'erc20' | 'erc721' | 'erc1155';

export interface TokenGateConfig {
  contractAddress: string;
  tokenStandard: TokenStandard;
  tokenId?: string;
  minBalance: string;
}

export interface TokenInfo {
  name: string;
  symbol: string;
  decimals?: number;
}

export interface VerificationResult {
  hasAccess: boolean;
  balance: string;
  requiredBalance: string;
}

const verificationCache = new Map<string, { result: VerificationResult; timestamp: number }>();
const CACHE_TTL_MS = 60000;

function getCacheKey(walletAddress: string, config: TokenGateConfig): string {
  return `${walletAddress.toLowerCase()}-${config.contractAddress.toLowerCase()}-${config.tokenStandard}-${config.tokenId || ''}-${config.minBalance}`;
}

// Check balance for a single wallet
async function checkWalletBalance(
  walletAddress: string,
  config: TokenGateConfig
): Promise<bigint> {
  const address = walletAddress as Address;
  const contractAddress = config.contractAddress as Address;
  
  switch (config.tokenStandard) {
    case 'erc20': {
      return await publicClient.readContract({
        address: contractAddress,
        abi: ERC20_ABI,
        functionName: 'balanceOf',
        args: [address],
      });
    }

    case 'erc721': {
      if (config.tokenId) {
        try {
          const owner = await publicClient.readContract({
            address: contractAddress,
            abi: ERC721_ABI,
            functionName: 'ownerOf',
            args: [BigInt(config.tokenId)],
          });
          return owner.toLowerCase() === address.toLowerCase() ? BigInt(1) : BigInt(0);
        } catch {
          return BigInt(0);
        }
      } else {
        return await publicClient.readContract({
          address: contractAddress,
          abi: ERC721_ABI,
          functionName: 'balanceOf',
          args: [address],
        });
      }
    }

    case 'erc1155': {
      const tokenId = config.tokenId ? BigInt(config.tokenId) : BigInt(0);
      return await publicClient.readContract({
        address: contractAddress,
        abi: ERC1155_ABI,
        functionName: 'balanceOf',
        args: [address, tokenId],
      });
    }
    
    default:
      return BigInt(0);
  }
}

// Validate wallet address format
function isValidAddress(address: string): boolean {
  return typeof address === 'string' && /^0x[a-fA-F0-9]{40}$/i.test(address);
}

export async function verifyTokenAccess(
  walletAddress: string,
  config: TokenGateConfig,
  linkedWallets?: string[] | null
): Promise<VerificationResult> {
  // Validate primary wallet
  if (!isValidAddress(walletAddress)) {
    return {
      hasAccess: false,
      balance: '0',
      requiredBalance: config.minBalance,
    };
  }

  // Filter and dedupe linked wallets, excluding primary wallet
  const validLinkedWallets = linkedWallets
    ? Array.from(new Set(
        linkedWallets
          .filter(w => isValidAddress(w) && w.toLowerCase() !== walletAddress.toLowerCase())
          .map(w => w.toLowerCase())
      ))
    : [];

  // Create cache key that includes linked wallets
  const allWallets = [walletAddress.toLowerCase(), ...validLinkedWallets].sort();
  const cacheKey = `${allWallets.join(',')}-${config.contractAddress.toLowerCase()}-${config.tokenStandard}-${config.tokenId || ''}-${config.minBalance}`;
  const cached = verificationCache.get(cacheKey);
  
  if (cached && Date.now() - cached.timestamp < CACHE_TTL_MS) {
    return cached.result;
  }

  try {
    const minBalanceBigInt = BigInt(config.minBalance);
    let totalBalance: bigint = BigInt(0);

    // Check primary wallet
    try {
      totalBalance += await checkWalletBalance(walletAddress, config);
    } catch (e) {
      console.warn(`Failed to check balance for primary wallet ${walletAddress}:`, e);
    }

    // Check linked wallets
    for (const linkedWallet of validLinkedWallets) {
      try {
        totalBalance += await checkWalletBalance(linkedWallet, config);
      } catch (e) {
        // Ignore errors for individual linked wallets
        console.warn(`Failed to check balance for linked wallet ${linkedWallet}:`, e);
      }
    }

    const result: VerificationResult = {
      hasAccess: totalBalance >= minBalanceBigInt,
      balance: totalBalance.toString(),
      requiredBalance: config.minBalance,
    };

    verificationCache.set(cacheKey, { result, timestamp: Date.now() });
    return result;

  } catch (error) {
    console.error('Token verification error:', error);
    return {
      hasAccess: false,
      balance: '0',
      requiredBalance: config.minBalance,
    };
  }
}

export async function getTokenInfo(
  contractAddress: string,
  tokenStandard: TokenStandard
): Promise<TokenInfo | null> {
  try {
    const address = contractAddress as Address;

    if (tokenStandard === 'erc20') {
      const [name, symbol, decimals] = await Promise.all([
        publicClient.readContract({ address, abi: ERC20_ABI, functionName: 'name' }),
        publicClient.readContract({ address, abi: ERC20_ABI, functionName: 'symbol' }),
        publicClient.readContract({ address, abi: ERC20_ABI, functionName: 'decimals' }),
      ]);
      return { name, symbol, decimals };
    }

    if (tokenStandard === 'erc721') {
      const [name, symbol] = await Promise.all([
        publicClient.readContract({ address, abi: ERC721_ABI, functionName: 'name' }),
        publicClient.readContract({ address, abi: ERC721_ABI, functionName: 'symbol' }),
      ]);
      return { name, symbol };
    }

    if (tokenStandard === 'erc1155') {
      return { name: 'ERC1155 Collection', symbol: 'ERC1155' };
    }

    return null;
  } catch (error) {
    console.error('Failed to fetch token info:', error);
    return null;
  }
}

export function generateInviteCode(): string {
  const chars = '23456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz';
  let code = '';
  for (let i = 0; i < 8; i++) {
    code += chars[Math.floor(Math.random() * chars.length)];
  }
  return code;
}

export function clearVerificationCache(walletAddress?: string): void {
  if (walletAddress) {
    const prefix = walletAddress.toLowerCase();
    const keysToDelete: string[] = [];
    verificationCache.forEach((_, key) => {
      if (key.startsWith(prefix)) {
        keysToDelete.push(key);
      }
    });
    keysToDelete.forEach(key => verificationCache.delete(key));
  } else {
    verificationCache.clear();
  }
}
