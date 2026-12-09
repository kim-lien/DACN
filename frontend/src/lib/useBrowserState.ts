import { useCallback, useMemo, useSyncExternalStore } from "react";
import { getUser } from "../api/client";
import { getCart, subscribeCart } from "./cart";

const sessionEvent = "nhai-session-updated";
const serverAccount = () => "null";
const accountSnapshot = () => JSON.stringify(getUser());
const serverReady = () => false;
const browserReady = () => true;

function subscribeSession(listener: () => void) {
  window.addEventListener("storage", listener);
  window.addEventListener("focus", listener);
  window.addEventListener(sessionEvent, listener);
  const timer = window.setInterval(listener, 15000);
  return () => {
    window.removeEventListener("storage", listener);
    window.removeEventListener("focus", listener);
    window.removeEventListener(sessionEvent, listener);
    window.clearInterval(timer);
  };
}

export function useBrowserReady() {
  return useSyncExternalStore(subscribeSession, browserReady, serverReady);
}

export function useAccount() {
  const raw = useSyncExternalStore(
    subscribeSession,
    accountSnapshot,
    serverAccount,
  );
  return useMemo(() => JSON.parse(raw) as ReturnType<typeof getUser>, [raw]);
}

export function useCart(userId?: number) {
  const subscribe = useCallback((listener: () => void) => {
    const unsubscribe = subscribeCart(listener);
    window.addEventListener("storage", listener);
    return () => {
      unsubscribe();
      window.removeEventListener("storage", listener);
    };
  }, []);
  const snapshot = useCallback(
    () => JSON.stringify(userId ? getCart(userId) : []),
    [userId],
  );
  const raw = useSyncExternalStore(subscribe, snapshot, () => "[]");
  return useMemo(() => JSON.parse(raw) as ReturnType<typeof getCart>, [raw]);
}

export function useSessionValue<T>(key: string | null): T | null {
  const snapshot = useCallback(
    () => (key ? sessionStorage.getItem(key) : null),
    [key],
  );
  const raw = useSyncExternalStore(subscribeSession, snapshot, () => null);
  return useMemo(() => {
    if (!raw) return null;
    try {
      return JSON.parse(raw) as T;
    } catch {
      return null;
    }
  }, [raw]);
}
