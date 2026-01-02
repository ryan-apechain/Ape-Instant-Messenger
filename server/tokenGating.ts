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

export async function verifyTokenAccess(
  walletAddress: string,
  config: TokenGateConfig
): Promise<VerificationResult> {
  const cacheKey = getCacheKey(walletAddress, config);
  const cached = verificationCache.get(cacheKey);
  
  if (cached && Date.now() - cached.timestamp < CACHE_TTL_MS) {
    return cached.result;
  }

  try {
    const address = walletAddress as Address;
    const contractAddress = config.contractAddress as Address;
    let balance: bigint = BigInt(0);
    const minBalanceBigInt = BigInt(config.minBalance);

    switch (config.tokenStandard) {
      case 'erc20': {
        balance = await publicClient.readContract({
          address: contractAddress,
          abi: ERC20_ABI,
          functionName: 'balanceOf',
          args: [address],
        });
        break;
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
            balance = owner.toLowerCase() === address.toLowerCase() ? BigInt(1) : BigInt(0);
          } catch {
            balance = BigInt(0);
          }
        } else {
          balance = await publicClient.readContract({
            address: contractAddress,
            abi: ERC721_ABI,
            functionName: 'balanceOf',
            args: [address],
          });
        }
        break;
      }

      case 'erc1155': {
        const tokenId = config.tokenId ? BigInt(config.tokenId) : BigInt(0);
        balance = await publicClient.readContract({
          address: contractAddress,
          abi: ERC1155_ABI,
          functionName: 'balanceOf',
          args: [address, tokenId],
        });
        break;
      }
    }

    const result: VerificationResult = {
      hasAccess: balance >= minBalanceBigInt,
      balance: balance.toString(),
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
