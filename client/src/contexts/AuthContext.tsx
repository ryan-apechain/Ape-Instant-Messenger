import { createContext, useContext, useState, useEffect, useCallback, type ReactNode } from "react";
import { useAccount, useDisconnect } from "wagmi";
import { useMutation } from "@tanstack/react-query";
import { apiRequest, queryClient } from "@/lib/queryClient";
import type { User } from "@shared/schema";

interface AuthContextType {
  user: User | null;
  isLoading: boolean;
  isAuthenticated: boolean;
  walletAddress: string | undefined;
  isConnected: boolean;
  login: (walletAddress: string) => Promise<User>;
  logout: () => void;
  updateUser: (updates: Partial<User>) => Promise<User>;
  refetchUser: () => void;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export function AuthProvider({ children }: { children: ReactNode }) {
  const { address, isConnected } = useAccount();
  const { disconnect } = useDisconnect();
  const [user, setUser] = useState<User | null>(null);
  const [isLoading, setIsLoading] = useState(false);

  const loginMutation = useMutation({
    mutationFn: async (walletAddress: string) => {
      const response = await apiRequest("POST", "/api/auth/login", { walletAddress });
      return response.json();
    },
    onSuccess: (data) => {
      setUser(data);
    },
  });

  const updateMutation = useMutation({
    mutationFn: async (updates: Partial<User>) => {
      const response = await apiRequest("PATCH", `/api/users/${user?.id}`, updates);
      return response.json();
    },
    onSuccess: (data) => {
      setUser(data);
    },
  });

  // Auto-login when wallet connects
  useEffect(() => {
    if (isConnected && address && !user && !loginMutation.isPending) {
      loginMutation.mutate(address);
    } else if (!isConnected) {
      setUser(null);
    }
  }, [isConnected, address]);

  const login = useCallback(async (walletAddress: string) => {
    return loginMutation.mutateAsync(walletAddress);
  }, [loginMutation]);

  const logout = useCallback(() => {
    disconnect();
    setUser(null);
    queryClient.clear();
  }, [disconnect]);

  const updateUser = useCallback(async (updates: Partial<User>) => {
    return updateMutation.mutateAsync(updates);
  }, [updateMutation]);

  const refetchUser = useCallback(() => {
    if (address) {
      loginMutation.mutate(address);
    }
  }, [address, loginMutation]);

  return (
    <AuthContext.Provider
      value={{
        user,
        isLoading: isLoading || loginMutation.isPending,
        isAuthenticated: !!user && isConnected,
        walletAddress: address,
        isConnected,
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
