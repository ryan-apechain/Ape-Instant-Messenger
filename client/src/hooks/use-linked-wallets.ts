import { useRef, useCallback } from "react";
import { apiRequest } from "@/lib/queryClient";

// Track last synced wallet set to detect changes
let lastSyncedKey = "";

export function useLinkedWalletSync() {
  const isSyncingRef = useRef(false);

  const syncLinkedWallets = useCallback(async (walletAddresses: string[]) => {
    if (isSyncingRef.current) return;
    
    // Normalize and dedupe addresses
    const normalizedAddresses = Array.from(new Set(
      walletAddresses
        .filter(w => typeof w === "string" && /^0x[a-fA-F0-9]{40}$/i.test(w))
        .map(w => w.toLowerCase())
    ));
    
    // Create a stable key to detect changes (handles additions AND removals)
    const currentKey = normalizedAddresses.sort().join(",");
    if (currentKey === lastSyncedKey) return;
    
    isSyncingRef.current = true;
    
    try {
      await apiRequest("POST", "/api/auth/sync-linked-wallets", {
        linkedWallets: normalizedAddresses,
      });
      
      // Update last synced state
      lastSyncedKey = currentKey;
      console.log("[LinkedWallets] Synced", normalizedAddresses.length, "linked wallets");
    } catch (error) {
      console.error("[LinkedWallets] Failed to sync:", error);
    } finally {
      isSyncingRef.current = false;
    }
  }, []);

  return { syncLinkedWallets };
}
