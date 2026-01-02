import { createContext, useContext, useState, useEffect, useCallback, type ReactNode } from "react";
import { useAccount, useDisconnect } from "wagmi";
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
  const { toast } = useToast();
  const [user, setUser] = useState<User | null>(null);
  const [sessionToken, setSessionToken] = useState<string | null>(() => {
    if (typeof window !== "undefined") {
      return localStorage.getItem(SESSION_TOKEN_KEY);
    }
    return null;
  });
  const [isLoading, setIsLoading] = useState(false);

  // Simple login - Glyph handles wallet authentication, we just sync with our backend
  const loginMutation = useMutation({
    mutationFn: async (walletAddress: string) => {
      const response = await apiRequest("POST", "/api/auth/login", { walletAddress });
      return response.json();
    },
    onSuccess: (data) => {
      console.log("[Auth] Login success, setting user and session");
      setUser(data.user);
      if (data.sessionToken) {
        setSessionToken(data.sessionToken);
        localStorage.setItem(SESSION_TOKEN_KEY, data.sessionToken);
        queryClient.invalidateQueries();
        
        // Force navigation to messenger after successful login
        // This ensures navigation happens even if useEffect in Landing doesn't fire
        if (data.user?.isProfileComplete) {
          console.log("[Auth] Profile complete, navigating to messenger");
          window.location.href = "/messenger";
        }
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

  // Track if we've attempted login for this address to prevent double attempts
  const [loginAttempted, setLoginAttempted] = useState<string | null>(null);

  // Auto-login when wallet connects (Glyph handles the signature verification)
  useEffect(() => {
    const attemptLogin = async () => {
      if (isConnected && address && !user && !loginMutation.isPending && loginAttempted !== address) {
        setLoginAttempted(address);
        try {
          await loginMutation.mutateAsync(address);
        } catch (error) {
          // Reset login attempted on error so user can try again
          setLoginAttempted(null);
        }
      }
    };
    
    if (isConnected && address && !user) {
      attemptLogin();
    } else if (!isConnected) {
      setUser(null);
      setSessionToken(null);
      setLoginAttempted(null);
      localStorage.removeItem(SESSION_TOKEN_KEY);
    }
  }, [isConnected, address, user, loginMutation.isPending]);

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
