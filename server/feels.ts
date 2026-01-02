import { createPublicClient, http, parseAbi } from "viem";

// ApeChain configuration
const apeChain = {
  id: 33139,
  name: "ApeChain",
  nativeCurrency: {
    decimals: 18,
    name: "ApeCoin",
    symbol: "APE",
  },
  rpcUrls: {
    default: { http: ["https://apechain.calderachain.xyz/http"] },
  },
  blockExplorers: {
    default: { name: "ApeChain Explorer", url: "https://apechain.calderaexplorer.xyz" },
  },
};

// Otherside Feels contract address on ApeChain
const FEELS_CONTRACT_ADDRESS = "0xd8fe86bf80724f87c508cda1079eff571126d1e1" as const;

// Known Feels token IDs (we'll check balances for these)
// These are the initial Otherside Feels available
const KNOWN_FEELS_TOKEN_IDS = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15];

// ERC1155 ABI for the functions we need
const ERC1155_ABI = parseAbi([
  "function balanceOf(address account, uint256 id) view returns (uint256)",
  "function balanceOfBatch(address[] accounts, uint256[] ids) view returns (uint256[])",
  "function uri(uint256 _id) view returns (string)",
]);

// Create viem client for ApeChain
const client = createPublicClient({
  chain: apeChain as any,
  transport: http(apeChain.rpcUrls.default.http[0]),
});

export interface Feel {
  tokenId: number;
  name: string;
  description?: string;
  imageUrl: string;
  animationUrl?: string;
  balance: number;
}

// Cache for Feels metadata (5 minute TTL)
const metadataCache = new Map<number, { data: any; timestamp: number }>();
const CACHE_TTL = 5 * 60 * 1000; // 5 minutes

// Cache for user balances (1 minute TTL)
const balanceCache = new Map<string, { balances: number[]; timestamp: number }>();
const BALANCE_CACHE_TTL = 60 * 1000; // 1 minute

// Default placeholder Feels for when we can't fetch from chain
// These represent the known Otherside Feels stickers
const DEFAULT_FEELS: Feel[] = [
  { tokenId: 0, name: "Head Bop", imageUrl: "https://33425813-files.gitbook.io/~/files/v0/b/gitbook-x-prod.appspot.com/o/spaces%2FbIBFTVTQoxu1YByrB4tU%2Fuploads%2FrSE7Zq7RVtqIGDZk6wfe%2FOS_HeadBop.gif?alt=media&token=49d79833-6cd6-4fd2-af23-b76858f5f447", balance: 0 },
  { tokenId: 1, name: "Shock", imageUrl: "https://33425813-files.gitbook.io/~/files/v0/b/gitbook-x-prod.appspot.com/o/spaces%2FbIBFTVTQoxu1YByrB4tU%2Fuploads%2FMSmAzZg9f3Z3rI1YryxQ%2FOS_Shock.gif?alt=media&token=0ad9c2fc-ae53-498e-8320-cd95453d23de", balance: 0 },
];

async function fetchTokenMetadata(tokenId: number): Promise<any | null> {
  // Check cache first
  const cached = metadataCache.get(tokenId);
  if (cached && Date.now() - cached.timestamp < CACHE_TTL) {
    return cached.data;
  }

  try {
    // Get URI from contract
    const uri = await client.readContract({
      address: FEELS_CONTRACT_ADDRESS,
      abi: ERC1155_ABI,
      functionName: "uri",
      args: [BigInt(tokenId)],
    });

    if (!uri) return null;

    // Replace {id} placeholder with actual token ID (64-char hex, lowercase, zero-padded)
    const hexId = tokenId.toString(16).padStart(64, "0");
    const resolvedUri = (uri as string).replace("{id}", hexId);

    // Convert IPFS URI to HTTP if needed - use Cloudflare gateway for better reliability
    const httpUri = resolvedUri.replace("ipfs://", "https://cloudflare-ipfs.com/ipfs/");

    // Fetch metadata
    const response = await fetch(httpUri, { 
      signal: AbortSignal.timeout(5000) // 5 second timeout
    });
    
    if (!response.ok) return null;
    
    const metadata = await response.json();
    
    // Cache the result
    metadataCache.set(tokenId, { data: metadata, timestamp: Date.now() });
    
    return metadata;
  } catch (error) {
    console.error(`Failed to fetch metadata for token ${tokenId}:`, error);
    return null;
  }
}

async function getTokenBalances(walletAddress: string): Promise<number[]> {
  // Check cache
  const cacheKey = walletAddress.toLowerCase();
  const cached = balanceCache.get(cacheKey);
  if (cached && Date.now() - cached.timestamp < BALANCE_CACHE_TTL) {
    console.log(`[Feels] Using cached balances for ${walletAddress}:`, cached.balances);
    return cached.balances;
  }

  try {
    console.log(`[Feels] Fetching balances for wallet: ${walletAddress}`);
    console.log(`[Feels] Contract: ${FEELS_CONTRACT_ADDRESS}`);
    console.log(`[Feels] Token IDs: ${KNOWN_FEELS_TOKEN_IDS.join(", ")}`);
    
    // Prepare batch query
    const accounts = KNOWN_FEELS_TOKEN_IDS.map(() => walletAddress as `0x${string}`);
    const ids = KNOWN_FEELS_TOKEN_IDS.map((id) => BigInt(id));

    const balances = await client.readContract({
      address: FEELS_CONTRACT_ADDRESS,
      abi: ERC1155_ABI,
      functionName: "balanceOfBatch",
      args: [accounts, ids],
    });

    const balanceNumbers = (balances as bigint[]).map((b) => Number(b));
    console.log(`[Feels] Raw balances for ${walletAddress}:`, balanceNumbers);
    
    // Cache the result
    balanceCache.set(cacheKey, { balances: balanceNumbers, timestamp: Date.now() });
    
    return balanceNumbers;
  } catch (error) {
    console.error("[Feels] Failed to fetch token balances:", error);
    return KNOWN_FEELS_TOKEN_IDS.map(() => 0);
  }
}

export async function getUserFeels(walletAddress: string): Promise<Feel[]> {
  const balances = await getTokenBalances(walletAddress);
  const feels: Feel[] = [];

  for (let i = 0; i < KNOWN_FEELS_TOKEN_IDS.length; i++) {
    const tokenId = KNOWN_FEELS_TOKEN_IDS[i];
    const balance = balances[i];

    // Only include Feels the user owns
    if (balance > 0) {
      const metadata = await fetchTokenMetadata(tokenId);
      
      if (metadata) {
        // Convert IPFS image URLs to HTTP - use Cloudflare gateway for reliability
        let imageUrl = metadata.image || metadata.animation_url || "";
        if (imageUrl.startsWith("ipfs://")) {
          imageUrl = imageUrl.replace("ipfs://", "https://cloudflare-ipfs.com/ipfs/");
        }

        let animationUrl = metadata.animation_url || "";
        if (animationUrl.startsWith("ipfs://")) {
          animationUrl = animationUrl.replace("ipfs://", "https://cloudflare-ipfs.com/ipfs/");
        }

        feels.push({
          tokenId,
          name: metadata.name || `Feel #${tokenId}`,
          description: metadata.description,
          imageUrl: animationUrl || imageUrl, // Prefer animation for GIFs
          animationUrl,
          balance,
        });
      }
    }
  }

  return feels;
}

// Get all available Feels (for preview/display purposes)
export async function getAllAvailableFeels(): Promise<Feel[]> {
  const feels: Feel[] = [];

  for (const tokenId of KNOWN_FEELS_TOKEN_IDS) {
    const metadata = await fetchTokenMetadata(tokenId);
    
    if (metadata) {
      let imageUrl = metadata.image || metadata.animation_url || "";
      if (imageUrl.startsWith("ipfs://")) {
        imageUrl = imageUrl.replace("ipfs://", "https://cloudflare-ipfs.com/ipfs/");
      }

      let animationUrl = metadata.animation_url || "";
      if (animationUrl.startsWith("ipfs://")) {
        animationUrl = animationUrl.replace("ipfs://", "https://cloudflare-ipfs.com/ipfs/");
      }

      feels.push({
        tokenId,
        name: metadata.name || `Feel #${tokenId}`,
        description: metadata.description,
        imageUrl: animationUrl || imageUrl,
        animationUrl,
        balance: 0,
      });
    }
  }

  // If no metadata could be fetched, return defaults
  if (feels.length === 0) {
    return DEFAULT_FEELS;
  }

  return feels;
}

export { FEELS_CONTRACT_ADDRESS };
