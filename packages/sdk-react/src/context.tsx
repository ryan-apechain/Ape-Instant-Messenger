import React, { createContext, useContext, useState, useCallback, useEffect, useMemo } from 'react';
import type { ApeIMContextValue, ApeIMProviderProps, WalletProvider } from './types';
import { createApeIMClient } from './client';

const ApeIMContext = createContext<ApeIMContextValue | null>(null);

export function ApeIMProvider({
  children, apiUrl = 'https://www.apeinstantmessenger.com', partnerId, client: suppliedClient,
  theme = 'system', onConnect, onDisconnect, provider, getAddress, signMessage,
}: ApeIMProviderProps) {
  const client = useMemo(() => suppliedClient || createApeIMClient({ apiUrl, partnerId }), [suppliedClient, apiUrl, partnerId]);
  const [session, setSession] = useState(() => client.getSession());
  const [isLoading, setIsLoading] = useState(false);
  const [isWidgetOpen, setIsWidgetOpen] = useState(false);
  // Callback-only adapters represent their own wallet. Do not read, query, or
  // subscribe to an unrelated browser extension unless a provider was supplied.
  const selected = useMemo<WalletProvider | undefined>(() => {
    if (provider) return provider;
    if (getAddress && signMessage) return undefined;
    const injected = typeof window !== 'undefined' ? window.ethereum as any : undefined;
    return injected?.providerMap?.get?.('glyph') ||
      injected?.providers?.find((candidate: any) => candidate.isGlyph) || injected;
  }, [provider, getAddress, signMessage]);

  useEffect(() => {
    try { localStorage.removeItem('ape_im_sdk_session'); } catch { /* Legacy migration only; no credential persistence. */ }
    setSession(client.getSession());
    return client.subscribeSession(setSession);
  }, [client]);

  const disconnect = useCallback(() => {
    void client.disconnect().catch(() => { /* Local credentials are cleared even if offline. */ });
    onDisconnect?.();
  }, [client, onDisconnect]);

  const connect = useCallback(async () => {
    if (!(getAddress && signMessage) && !selected) throw new Error('Supply a wallet provider or getAddress/signMessage adapter');
    setIsLoading(true);
    try {
      const user = await client.connect({
        getAddress: getAddress || (async () => {
          const accounts = await selected!.request({ method: 'eth_requestAccounts' });
          if (!Array.isArray(accounts) || typeof accounts[0] !== 'string') throw new Error('Wallet returned no address');
          return accounts[0];
        }),
        signMessage: signMessage || (async message => {
          const accounts = getAddress ? [await getAddress()] : await selected!.request({ method: 'eth_accounts' }) as string[];
          return await selected!.request({ method: 'personal_sign', params: [message, accounts[0]] }) as string;
        }),
        ...(selected ? { getChainId: async () => Number(await selected.request({ method: 'eth_chainId' })) } : {}),
      });
      onConnect?.(user);
    } finally { setIsLoading(false); }
  }, [client, selected, getAddress, signMessage, onConnect]);

  useEffect(() => {
    const changed = () => disconnect();
    selected?.on?.('accountsChanged', changed);
    selected?.on?.('chainChanged', changed);
    return () => {
      selected?.removeListener?.('accountsChanged', changed);
      selected?.removeListener?.('chainChanged', changed);
    };
  }, [selected, disconnect]);

  useEffect(() => {
    if (!getAddress || !session) return;
    let active = true;
    void Promise.resolve().then(getAddress).then(address => {
      if (active && address.toLowerCase() !== session.user.walletAddress.toLowerCase()) disconnect();
    }).catch(() => { if (active) disconnect(); });
    return () => { active = false; };
  }, [getAddress, session?.sessionToken, disconnect]);

  // Supplied clients can outlive a React tree. An owned client is disconnected
  // on unmount; no global session singleton or browser storage is used.
  useEffect(() => () => { if (!suppliedClient) void client.disconnect().catch(() => {}); }, [client, suppliedClient]);

  const openWidget = useCallback(() => setIsWidgetOpen(true), []);
  const closeWidget = useCallback(() => setIsWidgetOpen(false), []);
  return <ApeIMContext.Provider value={{
    user: session?.user || null, sessionToken: session?.sessionToken || null,
    client, isConnected: !!session, isLoading, apiUrl: client.apiUrl, theme,
    connect, disconnect, openWidget, closeWidget, isWidgetOpen,
  }}>{children}</ApeIMContext.Provider>;
}

export function useApeIM(): ApeIMContextValue {
  const context = useContext(ApeIMContext);
  if (!context) throw new Error('useApeIM must be used within an ApeIMProvider');
  return context;
}

declare global {
  interface Window { ethereum?: WalletProvider }
}
