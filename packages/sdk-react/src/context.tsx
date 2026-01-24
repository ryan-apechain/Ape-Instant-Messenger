import { createContext, useContext, useState, useCallback, useEffect, ReactNode } from 'react';
import type { ApeIMContextValue, User } from './types';

const ApeIMContext = createContext<ApeIMContextValue | null>(null);

interface ApeIMProviderProps {
  children: ReactNode;
  apiUrl?: string;
  theme?: 'light' | 'dark' | 'system';
  onConnect?: (user: User) => void;
  onDisconnect?: () => void;
}

export function ApeIMProvider({ 
  children, 
  apiUrl = 'https://www.apeinstantmessenger.com', 
  theme = 'system',
  onConnect,
  onDisconnect,
}: ApeIMProviderProps) {
  const [user, setUser] = useState<User | null>(null);
  const [sessionToken, setSessionToken] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isWidgetOpen, setIsWidgetOpen] = useState(false);

  const normalizedApiUrl = apiUrl.endsWith('/') ? apiUrl.slice(0, -1) : apiUrl;

  useEffect(() => {
    const storedToken = localStorage.getItem('ape_im_sdk_session');
    if (storedToken) {
      validateSession(storedToken);
    } else {
      setIsLoading(false);
    }
  }, []);

  const validateSession = async (token: string) => {
    try {
      const res = await fetch(`${normalizedApiUrl}/api/users/me`, {
        headers: { 'X-Session-Token': token }
      });
      if (res.ok) {
        const userData = await res.json();
        setUser(userData);
        setSessionToken(token);
        onConnect?.(userData);
      } else {
        localStorage.removeItem('ape_im_sdk_session');
      }
    } catch (err) {
      console.error('Session validation failed:', err);
    } finally {
      setIsLoading(false);
    }
  };

  const connect = useCallback(async () => {
    if (typeof window === 'undefined') {
      console.warn('Ape IM SDK: Cannot connect in SSR environment');
      return;
    }
    
    const ethereum = window.ethereum as any;
    
    if (!ethereum) {
      console.warn('Ape IM SDK: No wallet detected');
      alert('Ape IM requires Glyph wallet. Please install Glyph to use chat.');
      window.open('https://useglyph.io', '_blank');
      return;
    }
    
    // Find the Glyph provider - check multiple detection methods
    let glyphProvider = null;
    
    // Method 1: Direct isGlyph flag on ethereum object
    if (ethereum.isGlyph) {
      glyphProvider = ethereum;
    }
    // Method 2: Check providerMap (EIP-6963 style)
    else if (ethereum.providerMap?.get?.('glyph')) {
      glyphProvider = ethereum.providerMap.get('glyph');
    }
    // Method 3: Check providers array for Glyph
    else if (ethereum.providers?.length) {
      glyphProvider = ethereum.providers.find((p: any) => p.isGlyph);
    }
    // Method 4: Mobile in-app browser - if single provider and no MetaMask/Coinbase flags, likely Glyph
    else if (!ethereum.isMetaMask && !ethereum.isCoinbaseWallet && !ethereum.isBraveWallet && !ethereum.isRabby) {
      // In mobile Glyph browser, ethereum is Glyph even without isGlyph flag
      glyphProvider = ethereum;
    }
    
    if (!glyphProvider) {
      console.warn('Ape IM SDK: Glyph wallet required but not detected');
      alert('Ape IM requires Glyph wallet. Please install Glyph to use chat.');
      window.open('https://useglyph.io', '_blank');
      return;
    }

    setIsLoading(true);
    try {
      const accounts = await glyphProvider.request({ 
        method: 'eth_requestAccounts' 
      });
      
      if (!accounts || accounts.length === 0) {
        throw new Error('No accounts returned from wallet');
      }
      
      const walletAddress = accounts[0];

      // Step 1: Request auth challenge from server
      const challengeRes = await fetch(`${normalizedApiUrl}/api/auth/challenge`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ walletAddress })
      });

      if (!challengeRes.ok) {
        const errorText = await challengeRes.text();
        throw new Error(`Failed to get challenge: ${errorText}`);
      }

      const { challenge } = await challengeRes.json();

      // Step 2: Sign the challenge message with wallet
      const signature = await glyphProvider.request({
        method: 'personal_sign',
        params: [challenge, walletAddress]
      });

      // Step 3: Verify signature and get session
      const verifyRes = await fetch(`${normalizedApiUrl}/api/auth/verify`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ walletAddress, signature })
      });

      if (!verifyRes.ok) {
        const errorText = await verifyRes.text();
        throw new Error(`Authentication failed: ${errorText}`);
      }

      const data = await verifyRes.json();
      setUser(data.user);
      setSessionToken(data.sessionToken);
      localStorage.setItem('ape_im_sdk_session', data.sessionToken);
      onConnect?.(data.user);
    } catch (err) {
      console.error('Ape IM SDK: Connection failed:', err);
      setIsLoading(false);
      throw err;
    } finally {
      setIsLoading(false);
    }
  }, [normalizedApiUrl, onConnect]);

  const disconnect = useCallback(() => {
    if (sessionToken) {
      fetch(`${normalizedApiUrl}/api/auth/logout`, {
        method: 'POST',
        headers: { 'X-Session-Token': sessionToken }
      }).catch(console.error);
    }
    setUser(null);
    setSessionToken(null);
    localStorage.removeItem('ape_im_sdk_session');
    onDisconnect?.();
  }, [normalizedApiUrl, sessionToken, onDisconnect]);

  const openWidget = useCallback(() => setIsWidgetOpen(true), []);
  const closeWidget = useCallback(() => setIsWidgetOpen(false), []);

  const value: ApeIMContextValue = {
    user,
    isConnected: !!user,
    isLoading,
    sessionToken,
    apiUrl: normalizedApiUrl,
    theme,
    connect,
    disconnect,
    openWidget,
    closeWidget,
    isWidgetOpen,
  };

  return (
    <ApeIMContext.Provider value={value}>
      {children}
    </ApeIMContext.Provider>
  );
}

export function useApeIM(): ApeIMContextValue {
  const context = useContext(ApeIMContext);
  if (!context) {
    throw new Error('useApeIM must be used within an ApeIMProvider');
  }
  return context;
}

declare global {
  interface Window {
    ethereum?: {
      request: (args: { method: string; params?: unknown[] }) => Promise<string[]>;
      on: (event: string, callback: (...args: unknown[]) => void) => void;
      removeListener: (event: string, callback: (...args: unknown[]) => void) => void;
    };
  }
}
