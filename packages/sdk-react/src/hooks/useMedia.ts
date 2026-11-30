import { useEffect, useState } from 'react';
import { useApeIM } from '../context';

export function useMedia(reference?: string | null) {
  const { client, sessionToken } = useApeIM();
  const [result, setResult] = useState<{ reference: string; token: string | null; owner: typeof client; url?: string; error?: Error }>();
  useEffect(() => {
    if (!reference) return;
    let active = true;
    let objectUrl: string | undefined;
    if (!reference.startsWith('/objects/')) {
      try { setResult({ reference, token: sessionToken, owner: client, url: client.resolveMediaUrl(reference) }); }
      catch (cause) { setResult({ reference, token: sessionToken, owner: client, error: cause as Error }); }
      return;
    }
    void client.fetchMedia(reference).then(blob => {
      if (!active) return;
      objectUrl = URL.createObjectURL(blob);
      setResult({ reference, token: sessionToken, owner: client, url: objectUrl });
    }).catch(cause => { if (active) setResult({ reference, token: sessionToken, owner: client, error: cause instanceof Error ? cause : new Error('Media unavailable') }); });
    return () => { active = false; if (objectUrl) URL.revokeObjectURL(objectUrl); };
  }, [client, reference, sessionToken]);
  return result && result.reference === reference && result.token === sessionToken && result.owner === client
    ? { url: result.url, error: result.error } : { url: undefined, error: undefined };
}
