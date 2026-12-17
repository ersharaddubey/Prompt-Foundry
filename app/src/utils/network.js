import { useEffect, useRef } from 'react';
import * as Network from 'expo-network';

const isOnline = (s) => !!s?.isConnected && s.isInternetReachable !== false;

// Internet jaane ke baad wapas aaye tabhi callback chalta hai.
export function useReconnect(callback) {
  const latest = useRef(callback);
  latest.current = callback;

  useEffect(() => {
    let online = null;
    const update = (state) => {
      const next = isOnline(state);
      if (online === false && next) latest.current();
      online = next;
    };
    const sub = Network.addNetworkStateListener(update);
    Network.getNetworkStateAsync().then((s) => { if (online === null) update(s); }).catch(() => {});
    return () => sub.remove();
  }, []);
}
