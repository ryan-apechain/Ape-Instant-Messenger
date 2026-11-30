import { createContext, useContext, useState, useCallback, useEffect, useRef } from 'react';
import type { ApeIMContextValue, User, ApeIMProviderProps } from './types';

const ApeIMContext = createContext<ApeIMContextValue | null>(null);

export function ApeIMProvider({ 
  children, 
  apiUrl = 'https://www.apeinstantmessenger.com', 
  theme = 'system',
  onConnect,
  onDisconnect,
  provider,
  getAddress,
  signMessage,
}: ApeIMProviderProps) {
  const [user, setUser] = useState<User | null>(null);
  const [sessionToken, setSessionToken] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isWidgetOpen, setIsWidgetOpen] = useState(false);
  const connectionEpoch = useRef(0);

  const normalizedApiUrl = apiUrl.endsWith('/') ? apiUrl.slice(0, -1) : apiUrl;

  useEffect(() => {
    // Remove legacy persisted credentials. SDK bearer tokens now live only in memory.
    try { localStorage.removeItem('ape_im_sdk_session'); } catch { /* Storage may be disabled. */ }
    setIsLoading(false);
  }, []);

  const connect = useCallback(async () => {
    if (typeof window === 'undefined') {
      console.warn('Ape IM SDK: Cannot connect in SSR environment');
      return;
    }
    
    const ethereum = (provider || window.ethereum) as any;
    
    if (!ethereum && !(getAddress && signMessage)) throw new Error('Supply a wallet provider or getAddress/signMessage adapter.');
    
    // Find the Glyph provider - check multiple detection methods
    let glyphProvider = null;
    
    // Method 1: Direct isGlyph flag on ethereum object
    if (provider || (getAddress && signMessage)) {
      glyphProvider = ethereum;
    } else if (ethereum?.isGlyph) {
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
    
    if (!glyphProvider && !(getAddress && signMessage)) throw new Error('No supported wallet found. Supply an explicit provider.');

    setIsLoading(true);
    const epoch = ++connectionEpoch.current;
    try {
      const accounts = getAddress ? [await getAddress()] : await glyphProvider.request({ 
        method: 'eth_requestAccounts' 
      });
      
      if (!accounts || accounts.length === 0) {
        throw new Error('No accounts returned from wallet');
      }
      
      const walletAddress = accounts[0];
      if (!/^0x[0-9a-fA-F]{40}$/.test(walletAddress)) throw new Error('Invalid wallet address');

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

      const { challenge, chainId } = await challengeRes.json();
      if (glyphProvider) {
        const connectedChain = await glyphProvider.request({ method: 'eth_chainId' });
        if (Number(connectedChain) !== chainId) throw new Error(`Switch your wallet to chain ${chainId}`);
      }

      // Step 2: Sign the challenge message with wallet
      const signature = signMessage ? await signMessage(challenge) : await glyphProvider.request({
        method: 'personal_sign',
        params: [challenge, walletAddress]
      });

      // Step 3: Verify signature and get session
      const verifyRes = await fetch(`${normalizedApiUrl}/api/auth/verify`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ walletAddress, signature, chainId })
      });

      if (!verifyRes.ok) {
        const errorText = await verifyRes.text();
        throw new Error(`Authentication failed: ${errorText}`);
      }

      const data = await verifyRes.json();
      if (epoch !== connectionEpoch.current) return;
      setUser(data.user);
      setSessionToken(data.sessionToken);
      onConnect?.(data.user);
    } catch (err) {
      console.error('Ape IM SDK: Connection failed:', err);
      setIsLoading(false);
      throw err;
    } finally {
      setIsLoading(false);
    }
  }, [normalizedApiUrl, onConnect, provider, getAddress, signMessage]);

  const disconnect = useCallback(() => {
    connectionEpoch.current++;
    if (sessionToken) {
      fetch(`${normalizedApiUrl}/api/auth/logout`, {
        method: 'POST',
        headers: { 'X-Session-Token': sessionToken }
      }).catch(console.error);
    }
    setUser(null);
    setSessionToken(null);
    onDisconnect?.();
  }, [normalizedApiUrl, sessionToken, onDisconnect]);

  useEffect(() => {
    const wallet = provider || (typeof window !== 'undefined' ? window.ethereum : undefined);
    const changed = () => disconnect();
    wallet?.on?.('accountsChanged', changed);
    wallet?.on?.('chainChanged', changed);
    return () => {
      wallet?.removeListener?.('accountsChanged', changed);
      wallet?.removeListener?.('chainChanged', changed);
    };
  }, [provider, disconnect]);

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
