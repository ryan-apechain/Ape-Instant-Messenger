import { createPublicClient, http, isAddress, isHex, verifyMessage, type Address, type Hex } from "viem";
import { apeChain } from "viem/chains";

export const AUTH_CHAIN_ID = apeChain.id;
const walletClient = createPublicClient({
  chain: apeChain,
  transport: http("https://apechain.calderachain.xyz/http", { timeout: 8000, retryCount: 0 }),
  ccipRead: false,
});

export async function verifyWalletSignature(
  address: string, message: string, signature: string,
  client: Pick<typeof walletClient, "verifyMessage" | "getChainId"> = walletClient,
): Promise<boolean> {
  if (!isAddress(address, { strict: false }) || !isHex(signature) || signature.length > 32770) return false;
  const parameters = { address: address as Address, message, signature: signature as Hex };
  // EOA verification is local; smart wallets are verified on ApeChain, never
  // by substituting their owner address. Viem's public action supports 1271/6492.
  try { if (await verifyMessage(parameters)) return true; } catch { /* Try the contract verifier. */ }
  try {
    if (await client.getChainId() !== AUTH_CHAIN_ID) return false;
    return await client.verifyMessage(parameters);
  } catch { return false; }
}
