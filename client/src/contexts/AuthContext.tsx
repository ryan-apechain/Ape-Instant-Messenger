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
  loginPending: boolean;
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

  // Secure login with signature verification
  const loginMutation = useMutation({
    mutationFn: async (walletAddress: string) => {
      // Step 1: Get challenge from server
      const challengeResponse = await apiRequest("POST", "/api/auth/challenge", { walletAddress });
      const { challenge } = await challengeResponse.json();
      
      // Step 2: Sign the challenge message
      const signature = await signMessageAsync({ message: challenge });
      
      // Step 3: Verify signature and get session
      const verifyResponse = await apiRequest("POST", "/api/auth/verify", { 
        walletAddress, 
        signature 
      });
      return verifyResponse.json();
    },
    onSuccess: (data) => {
      setUser(data.user);
      if (data.sessionToken) {
        setSessionToken(data.sessionToken);
        localStorage.setItem(SESSION_TOKEN_KEY, data.sessionToken);
        queryClient.invalidateQueries();
      }
    },
    onError: (error: Error) => {
      console.error("Login failed:", error);
      toast({
        title: "Login Failed",
        description: error.message || "Please try connecting your wallet again.",
        variant: "destructive",
      });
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

  // Track login in progress to prevent multiple attempts
  const [isLoginInProgress, setIsLoginInProgress] = useState(false);

  // Auto-login when wallet connects (Glyph handles the signature verification)
  useEffect(() => {
    // Only attempt login if:
    // 1. Wallet is connected
    // 2. We have an address
    // 3. No user is set yet
    // 4. We don't already have a session token (prevents re-login on page refresh)
    // 5. Login is not already in progress
    // 6. Login mutation is not pending
    const shouldLogin = isConnected && address && !user && !sessionToken && !isLoginInProgress && !loginMutation.isPending;
    
    if (shouldLogin) {
      setIsLoginInProgress(true);
      loginMutation.mutate(address, {
        onSettled: () => {
          setIsLoginInProgress(false);
        }
      });
    } else if (!isConnected && user) {
      // Wallet disconnected - clear session
      setUser(null);
      setSessionToken(null);
      localStorage.removeItem(SESSION_TOKEN_KEY);
    }
  }, [isConnected, address, user, sessionToken, isLoginInProgress, loginMutation.isPending]);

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
        setSessionToken(null);
        localStorage.removeItem(SESSION_TOKEN_KEY);
      }
    } catch (error) {
      console.error("Session validation error:", error);
    }
  };

  const login = useCallback(async () => {
    if (address) {
      await loginMutation.mutateAsync(address);
    }
  }, [address, loginMutation]);

  const logout = useCallback(async () => {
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
        isLoading: isLoading || loginMutation.isPending,
        isAuthenticated: !!user && isConnected && !!sessionToken,
        walletAddress: address,
        isConnected,
        sessionToken,
        loginPending: loginMutation.isPending || isLoginInProgress,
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
