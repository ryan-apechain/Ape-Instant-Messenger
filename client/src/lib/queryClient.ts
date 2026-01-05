import { QueryClient, QueryFunction } from "@tanstack/react-query";

const SESSION_TOKEN_KEY = "ape_im_session_token";

function getSessionToken(): string | null {
  if (typeof window !== "undefined") {
    return localStorage.getItem(SESSION_TOKEN_KEY);
  }
  return null;
}

async function throwIfResNotOk(res: Response) {
  if (!res.ok) {
    const text = (await res.text()) || res.statusText;
    throw new Error(`${res.status}: ${text}`);
  }
}

export async function apiRequest(
  method: string,
  url: string,
  data?: unknown | undefined,
): Promise<Response> {
  const headers: Record<string, string> = {};
  
  if (data) {
    headers["Content-Type"] = "application/json";
  }
  
  const sessionToken = getSessionToken();
  if (sessionToken) {
    headers["x-session-token"] = sessionToken;
  }

  const res = await fetch(url, {
    method,
    headers,
    body: data ? JSON.stringify(data) : undefined,
    credentials: "include",
  });

  await throwIfResNotOk(res);
  return res;
}

type UnauthorizedBehavior = "returnNull" | "throw";
export const getQueryFn: <T>(options: {
  on401: UnauthorizedBehavior;
}) => QueryFunction<T> =
  ({ on401: unauthorizedBehavior }) =>
  async ({ queryKey }) => {
    const headers: Record<string, string> = {};
    const sessionToken = getSessionToken();
    if (sessionToken) {
      headers["x-session-token"] = sessionToken;
    }

    const res = await fetch(queryKey.join("/") as string, {
      credentials: "include",
      headers,
    });

    if (unauthorizedBehavior === "returnNull" && res.status === 401) {
      return null;
    }

    await throwIfResNotOk(res);
    return await res.json();
  };

// GlyphWalletProvider provides its own QueryClient, so we capture it here
// for use in non-hook contexts (like WebSocket handlers)
let activeQueryClient: QueryClient | null = null;

export function setActiveQueryClient(client: QueryClient) {
  activeQueryClient = client;
}

export function getActiveQueryClient(): QueryClient | null {
  return activeQueryClient;
}

// Proxy object that delegates to the active QueryClient
// This allows existing code to call queryClient.invalidateQueries() etc.
export const queryClient = {
  invalidateQueries: (options?: any) => {
    if (activeQueryClient) {
      return activeQueryClient.invalidateQueries(options);
    }
    console.warn("No active QueryClient set");
  },
  setQueryData: (queryKey: any, data: any) => {
    if (activeQueryClient) {
      return activeQueryClient.setQueryData(queryKey, data);
    }
  },
  getQueryData: (queryKey: any) => {
    if (activeQueryClient) {
      return activeQueryClient.getQueryData(queryKey);
    }
    return undefined;
  },
  refetchQueries: (options?: any) => {
    if (activeQueryClient) {
      return activeQueryClient.refetchQueries(options);
    }
  },
  cancelQueries: (options?: any) => {
    if (activeQueryClient) {
      return activeQueryClient.cancelQueries(options);
    }
  },
};
