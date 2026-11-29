import { useEffect, useState, type AudioHTMLAttributes, type ImgHTMLAttributes } from "react";
import { useAuth } from "@/contexts/AuthContext";

// Fetch private media with the current cookie session and no browser caching,
// then use a short-lived local blob URL (never a URL token).
export function usePrivateMedia(path: string) {
  const { user, hasSession } = useAuth();
  const sessionIdentity = hasSession ? user?.id : undefined;
  const [loaded, setLoaded] = useState<{ path: string; token: string; url: string }>();
  const [error, setError] = useState(false);
  const isPrivate = path.startsWith("/objects/");
  useEffect(() => {
    setError(false);
    if (!isPrivate || !sessionIdentity) return;
    const controller = new AbortController();
    let blobUrl: string | undefined;
    void fetch(path, {
      credentials: "same-origin",
      cache: "no-store",
      signal: controller.signal,
    }).then(async (response) => {
      if (!response.ok) throw new Error("Media unavailable");
      const blob = await response.blob();
      if (controller.signal.aborted) return;
      blobUrl = URL.createObjectURL(blob);
      setLoaded({ path, token: sessionIdentity, url: blobUrl });
    }).catch(() => {
      if (!controller.signal.aborted) setError(true);
    });
    return () => {
      controller.abort();
      if (blobUrl) URL.revokeObjectURL(blobUrl);
    };
  }, [path, sessionIdentity, isPrivate]);
  return {
    url: isPrivate ? loaded?.path === path && loaded.token === sessionIdentity ? loaded.url : undefined : path,
    error,
  };
}

export function PrivateImage({ src = "", ...props }: ImgHTMLAttributes<HTMLImageElement>) {
  const { url, error } = usePrivateMedia(src);
  if (error) return <span className="text-xs">Image unavailable</span>;
  return <img {...props} src={url} onClick={() => { if (url) window.open(url, "_blank", "noopener"); }} />;
}

export function PrivateAudio({ src = "", ...props }: AudioHTMLAttributes<HTMLAudioElement>) {
  const { url, error } = usePrivateMedia(src);
  return <>
    <audio {...props} src={url} />
    {error && <span className="text-xs">Audio unavailable</span>}
  </>;
}
