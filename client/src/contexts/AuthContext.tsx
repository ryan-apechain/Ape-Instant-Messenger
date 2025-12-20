import { createContext, useContext, useState, useEffect, useCallback, type ReactNode } from "react";
import { useAccount, useDisconnect, useSignMessage } from "wagmi";
import { useMutation } from "@tanstack/react-query";
import { apiRequest, queryClient } from "@/lib/queryClient";
import { useToast } from "@/hooks/use-toast";
import type { User } from "@shared/schema";

interface AuthContextType {
  user: User | null;
  isLoading: boolean;
  isAuthenticated: boolean;
  walletAddress: string | undefined;
  isConnected: boolean;
  sessionToken: string | null;
  login: () => Promise<void>;
  logout: () => void;
  updateUser: (updates: Partial<User>) => Promise<User>;
  refetchUser: () => void;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

// Session storage key
const SESSION_TOKEN_KEY = "ape_im_session_token";

export function AuthProvider({ children }: { children: ReactNode }) {
  const { address, isConnected } = useAccount();
  const { disconnect } = useDisconnect();
  const { signMessageAsync } = useSignMessage();
  const { toast } = useToast();
  const [user, setUser] = useState<User | null>(null);
  const [sessionToken, setSessionToken] = useState<string | null>(() => {
    if (typeof window !== "undefined") {
      return localStorage.getItem(SESSION_TOKEN_KEY);
    }
    return null;
  });
  const [isLoading, setIsLoading] = useState(false);

  // Secure login with signature
  const secureLoginMutation = useMutation({
    mutationFn: async (walletAddress: string) => {
      // Step 1: Get challenge
      const challengeResponse = await apiRequest("POST", "/api/auth/challenge", { walletAddress });
      const { challenge } = await challengeResponse.json();

      // Step 2: Sign the challenge
      const signature = await signMessageAsync({ message: challenge });

      // Step 3: Verify signature and get session
      const verifyResponse = await apiRequest("POST", "/api/auth/verify", {
        walletAddress,
        signature,
      });
      return verifyResponse.json();
    },
    onSuccess: (data) => {
      setUser(data.user);
      if (data.sessionToken) {
        setSessionToken(data.sessionToken);
        localStorage.setItem(SESSION_TOKEN_KEY, data.sessionToken);
        // Invalidate all cached queries to ensure they use the new token
        queryClient.invalidateQueries();
      }
    },
    onError: (error: Error) => {
      console.error("Authentication failed:", error);
      toast({
        title: "Authentication Failed",
        description: error.message || "Please try connecting your wallet again.",
        variant: "destructive",
      });
      // Disconnect wallet on auth failure
      disconnect();
    },
  });

  const updateMutation = useMutation({
    mutationFn: async (updates: Partial<User>) => {
      const response = await fetch(`/api/users/${user?.id}`, {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          "x-session-token": sessionToken || "",
        },
        body: JSON.stringify(updates),
      });
      if (!response.ok) throw new Error("Failed to update user");
      return response.json();
    },
    onSuccess: (data) => {
      setUser(data);
    },
  });

  // Auto-login when wallet connects
  useEffect(() => {
    if (isConnected && address && !user && !secureLoginMutation.isPending) {
      secureLoginMutation.mutate(address);
    } else if (!isConnected) {
      setUser(null);
      setSessionToken(null);
      localStorage.removeItem(SESSION_TOKEN_KEY);
    }
  }, [isConnected, address]);

  // Validate existing session on mount
  useEffect(() => {
    if (sessionToken && !user) {
      validateSession();
    }
  }, []);

  const validateSession = async () => {
    if (!sessionToken) return;

    try {
      const response = await fetch("/api/users/me", {
        headers: {
          "x-session-token": sessionToken,
        },
      });

      if (response.ok) {
        const userData = await response.json();
        setUser(userData);
      } else {
        // Session invalid, clear it
        setSessionToken(null);
        localStorage.removeItem(SESSION_TOKEN_KEY);
      }
    } catch (error) {
      console.error("Session validation error:", error);
    }
  };

  const login = useCallback(async () => {
    if (address) {
      await secureLoginMutation.mutateAsync(address);
    }
  }, [address, secureLoginMutation]);

  const logout = useCallback(async () => {
    // Notify server
    if (sessionToken) {
      try {
        await fetch("/api/auth/logout", {
          method: "POST",
          headers: {
            "x-session-token": sessionToken,
          },
        });
      } catch {
        // Ignore errors during logout
      }
    }

    disconnect();
    setUser(null);
    setSessionToken(null);
    localStorage.removeItem(SESSION_TOKEN_KEY);
    queryClient.clear();
  }, [disconnect, sessionToken]);

  const updateUser = useCallback(async (updates: Partial<User>) => {
    return updateMutation.mutateAsync(updates);
  }, [updateMutation]);

  const refetchUser = useCallback(() => {
    validateSession();
  }, [sessionToken]);

  return (
    <AuthContext.Provider
      value={{
        user,
        isLoading: isLoading || secureLoginMutation.isPending,
        isAuthenticated: !!user && isConnected && !!sessionToken,
        walletAddress: address,
        isConnected,
        sessionToken,
        login,
        logout,
        updateUser,
        refetchUser,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error("useAuth must be used within an AuthProvider");
  }
  return context;
}
