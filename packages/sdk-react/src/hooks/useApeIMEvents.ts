import { useEffect, useRef, useState } from 'react';
import { useApeIM } from '../context';
import type { ApeIMEvent } from '../types';

export function useApeIMEvents(listener?: (event: ApeIMEvent) => void) {
  const { client } = useApeIM();
  const callback = useRef(listener);
  callback.current = listener;
  const [state, setState] = useState(client.getConnectionState);
  useEffect(() => {
    setState(client.getConnectionState());
    return client.subscribe(event => {
      if (event.type === 'connection') setState(event.data.state);
      callback.current?.(event);
    });
  }, [client]);
  return state;
}
