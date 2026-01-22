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

// All Otherside Feels contract addresses on ApeChain
const FEELS_CONTRACTS = [
  { address: "0xd8fe86bf80724f87c508cda1079eff571126d1e1" as const, name: "Otherside Feels" },
  { address: "0xfba8ea7b6bace05339124a08fcb0c7d448dcddc4" as const, name: "Otherside Feels 1" },
  { address: "0x91c737152df59db576fca16a41acadb71b0b758f" as const, name: "Otherside Feels 2" },
  { address: "0xc9bbac35307dcd6dd24bbae37862431fe0e8255b" as const, name: "Otherside Feels 3" },
  { address: "0x4f20552674bc7240b81bC718e1425019066BfA63" as const, name: "Otherside Feels 4" },
];

// Legacy single contract reference for backwards compatibility
const FEELS_CONTRACT_ADDRESS = FEELS_CONTRACTS[0].address;

// Known Feels token IDs (we'll check balances for these per contract)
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
  contractAddress: string;
  collectionName: string;
  name: string;
  description?: string;
  imageUrl: string;
  animationUrl?: string;
  balance: number;
}

// Cache for Feels metadata (5 minute TTL) - keyed by "contractAddress:tokenId"
const metadataCache = new Map<string, { data: any; timestamp: number }>();
const CACHE_TTL = 5 * 60 * 1000; // 5 minutes

// Cache for user balances (1 minute TTL) - keyed by "walletAddress:contractAddress"
const balanceCache = new Map<string, { balances: number[]; timestamp: number }>();
const BALANCE_CACHE_TTL = 60 * 1000; // 1 minute

// Default placeholder Feels for when we can't fetch from chain
// These represent the known Otherside Feels stickers
const DEFAULT_FEELS: Feel[] = [
  { tokenId: 0, contractAddress: FEELS_CONTRACTS[0].address, collectionName: FEELS_CONTRACTS[0].name, name: "Head Bop", imageUrl: "https://33425813-files.gitbook.io/~/files/v0/b/gitbook-x-prod.appspot.com/o/spaces%2FbIBFTVTQoxu1YByrB4tU%2Fuploads%2FrSE7Zq7RVtqIGDZk6wfe%2FOS_HeadBop.gif?alt=media&token=49d79833-6cd6-4fd2-af23-b76858f5f447", balance: 0 },
  { tokenId: 1, contractAddress: FEELS_CONTRACTS[0].address, collectionName: FEELS_CONTRACTS[0].name, name: "Shock", imageUrl: "https://33425813-files.gitbook.io/~/files/v0/b/gitbook-x-prod.appspot.com/o/spaces%2FbIBFTVTQoxu1YByrB4tU%2Fuploads%2FMSmAzZg9f3Z3rI1YryxQ%2FOS_Shock.gif?alt=media&token=0ad9c2fc-ae53-498e-8320-cd95453d23de", balance: 0 },
];

async function fetchTokenMetadata(contractAddress: string, tokenId: number): Promise<any | null> {
  // Check cache first
  const cacheKey = `${contractAddress.toLowerCase()}:${tokenId}`;
  const cached = metadataCache.get(cacheKey);
  if (cached && Date.now() - cached.timestamp < CACHE_TTL) {
    return cached.data;
  }

  try {
    // Get URI from contract
    const uri = await client.readContract({
      address: contractAddress as `0x${string}`,
      abi: ERC1155_ABI,
      functionName: "uri",
      args: [BigInt(tokenId)],
    });

    if (!uri) return null;

    // Replace {id} placeholder with actual token ID (64-char hex, lowercase, zero-padded)
    const hexId = tokenId.toString(16).padStart(64, "0");
    const resolvedUri = (uri as string).replace("{id}", hexId);

    // Convert IPFS URI to HTTP if needed - use nftstorage.link gateway for NFT assets
    const httpUri = resolvedUri.replace("ipfs://", "https://nftstorage.link/ipfs/");

    // Fetch metadata
    const response = await fetch(httpUri, { 
      signal: AbortSignal.timeout(5000) // 5 second timeout
    });
    
    if (!response.ok) return null;
    
    const metadata = await response.json();
    
    // Cache the result
    metadataCache.set(cacheKey, { data: metadata, timestamp: Date.now() });
    
    return metadata;
  } catch (error) {
    console.error(`Failed to fetch metadata for token ${tokenId} on ${contractAddress}:`, error);
    return null;
  }
}

async function getTokenBalancesForContract(walletAddress: string, contractAddress: string): Promise<number[]> {
  // Check cache
  const cacheKey = `${walletAddress.toLowerCase()}:${contractAddress.toLowerCase()}`;
  const cached = balanceCache.get(cacheKey);
  if (cached && Date.now() - cached.timestamp < BALANCE_CACHE_TTL) {
    return cached.balances;
  }

  try {
    // Prepare batch query
    const accounts = KNOWN_FEELS_TOKEN_IDS.map(() => walletAddress as `0x${string}`);
    const ids = KNOWN_FEELS_TOKEN_IDS.map((id) => BigInt(id));

    const balances = await client.readContract({
      address: contractAddress as `0x${string}`,
      abi: ERC1155_ABI,
      functionName: "balanceOfBatch",
      args: [accounts, ids],
    });

    const balanceNumbers = (balances as bigint[]).map((b) => Number(b));
    
    // Cache the result
    balanceCache.set(cacheKey, { balances: balanceNumbers, timestamp: Date.now() });
    
    return balanceNumbers;
  } catch (error) {
    console.error(`[Feels] Failed to fetch token balances for ${contractAddress}:`, error);
    return KNOWN_FEELS_TOKEN_IDS.map(() => 0);
  }
}

export async function getUserFeels(walletAddress: string): Promise<Feel[]> {
  const feels: Feel[] = [];

  // Query all Feels contracts in parallel
  const contractResults = await Promise.all(
    FEELS_CONTRACTS.map(async (contract) => {
      const balances = await getTokenBalancesForContract(walletAddress, contract.address);
      return { contract, balances };
    })
  );

  // Process results from all contracts
  for (const { contract, balances } of contractResults) {
    for (let i = 0; i < KNOWN_FEELS_TOKEN_IDS.length; i++) {
      const tokenId = KNOWN_FEELS_TOKEN_IDS[i];
      const balance = balances[i];

      // Only include Feels the user owns
      if (balance > 0) {
        const metadata = await fetchTokenMetadata(contract.address, tokenId);
        
        if (metadata) {
          // Convert IPFS image URLs to HTTP - use nftstorage.link gateway for NFT assets
          let imageUrl = metadata.image || metadata.animation_url || "";
          if (imageUrl.startsWith("ipfs://")) {
            imageUrl = imageUrl.replace("ipfs://", "https://nftstorage.link/ipfs/");
          }

          let animationUrl = metadata.animation_url || "";
          if (animationUrl.startsWith("ipfs://")) {
            animationUrl = animationUrl.replace("ipfs://", "https://nftstorage.link/ipfs/");
          }

          feels.push({
            tokenId,
            contractAddress: contract.address,
            collectionName: contract.name,
            name: metadata.name || `Feel #${tokenId}`,
            description: metadata.description,
            imageUrl: animationUrl || imageUrl, // Prefer animation for GIFs
            animationUrl,
            balance,
          });
        }
      }
    }
  }

  return feels;
}

// Get all available Feels (for preview/display purposes)
export async function getAllAvailableFeels(): Promise<Feel[]> {
  const feels: Feel[] = [];

  // Query all Feels contracts in parallel
  for (const contract of FEELS_CONTRACTS) {
    for (const tokenId of KNOWN_FEELS_TOKEN_IDS) {
      const metadata = await fetchTokenMetadata(contract.address, tokenId);
      
      if (metadata) {
        let imageUrl = metadata.image || metadata.animation_url || "";
        if (imageUrl.startsWith("ipfs://")) {
          imageUrl = imageUrl.replace("ipfs://", "https://nftstorage.link/ipfs/");
        }

        let animationUrl = metadata.animation_url || "";
        if (animationUrl.startsWith("ipfs://")) {
          animationUrl = animationUrl.replace("ipfs://", "https://nftstorage.link/ipfs/");
        }

        feels.push({
          tokenId,
          contractAddress: contract.address,
          collectionName: contract.name,
          name: metadata.name || `Feel #${tokenId}`,
          description: metadata.description,
          imageUrl: animationUrl || imageUrl,
          animationUrl,
          balance: 0,
        });
      }
    }
  }

  // If no metadata could be fetched, return defaults
  if (feels.length === 0) {
    return DEFAULT_FEELS;
  }

  return feels;
}

export { FEELS_CONTRACT_ADDRESS, FEELS_CONTRACTS };
