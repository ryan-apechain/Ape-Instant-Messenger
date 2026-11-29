import { createPublicClient, http, parseEther, type Address, type Hash } from "viem";
import { z } from "zod";

export const TIP_CHAIN_ID = 33139;
export const TIP_CONFIRMATIONS = BigInt(2);
const client = createPublicClient({
  transport: http("https://apechain.calderachain.xyz/http", { timeout: 10_000, retryCount: 1 }),
});

// Only native APE is supported by the existing send-tip UI. Reject token
// contracts rather than interpreting an unverified transfer as native currency.
export const tipRequestSchema = z.object({
  recipientId: z.string().min(1).max(255),
  tokenType: z.literal("native"),
  amount: z.string().max(78).regex(/^(0|[1-9]\d*)(\.\d{1,18})?$/)
    .refine((value) => /[1-9]/.test(value), "Amount must be positive"),
  txHash: z.string().regex(/^0x[0-9a-fA-F]{64}$/).transform((value) => value.toLowerCase() as Hash),
  conversationId: z.string().min(1).max(255).optional(),
}).strict();

export class TipVerificationError extends Error {
  constructor(message: string, public readonly statusCode = 400) {
    super(message);
  }
}

export type TipChainReader = Pick<typeof client,
  "getChainId" | "getTransaction" | "getTransactionReceipt" | "getBlockNumber" | "getBlock">;

export async function verifyNativeTip(
  input: z.infer<typeof tipRequestSchema>,
  sender: Address,
  recipient: Address,
  reader: TipChainReader = client,
): Promise<void> {
  try {
    const [chainId, tx, receipt, head] = await Promise.all([
      reader.getChainId(),
      reader.getTransaction({ hash: input.txHash }),
      reader.getTransactionReceipt({ hash: input.txHash }),
      reader.getBlockNumber({ cacheTime: 0 }),
    ]);
    if (chainId !== TIP_CHAIN_ID || tx.chainId !== TIP_CHAIN_ID) {
      throw new TipVerificationError("Transaction must be on ApeChain");
    }
    if (tx.hash.toLowerCase() !== input.txHash ||
        receipt.transactionHash.toLowerCase() !== input.txHash ||
        tx.from.toLowerCase() !== sender.toLowerCase() ||
        tx.to?.toLowerCase() !== recipient.toLowerCase() ||
        tx.value !== parseEther(input.amount) || tx.input !== "0x") {
      throw new TipVerificationError("Transaction does not match this native APE tip");
    }
    if (receipt.status !== "success") {
      throw new TipVerificationError("Transaction was not successful");
    }
    if (tx.blockHash !== receipt.blockHash || tx.blockNumber !== receipt.blockNumber ||
        head < receipt.blockNumber || head - receipt.blockNumber + BigInt(1) < TIP_CONFIRMATIONS) {
      throw new TipVerificationError("Transaction needs two confirmations", 409);
    }
    const block = await reader.getBlock({ blockNumber: receipt.blockNumber });
    if (block.hash !== receipt.blockHash) {
      throw new TipVerificationError("Transaction is no longer in the canonical chain", 409);
    }
  } catch (error) {
    if (error instanceof TipVerificationError) throw error;
    // Missing/pending transactions and RPC outages never create financial records.
    throw new TipVerificationError("Unable to verify transaction on ApeChain; retry after confirmation", 503);
  }
}
