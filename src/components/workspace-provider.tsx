"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";

export type WorkspaceStore = {
  id: string;
  name: string;
  slug: string;
  currency: string;
  role: string;
  reviewStatus: string;
  serviceStatus: string;
};

export type WorkspaceAccount = {
  id: string;
  name: string | null;
  email: string | null;
  phone?: string | null;
  locale?: string;
  hasTotp: boolean;
  platformRoles: string[];
  stores: WorkspaceStore[];
};

type WorkspaceContextValue = {
  status: "loading" | "authenticated" | "anonymous" | "error";
  account: WorkspaceAccount | null;
  mfaVerifiedAt: string | null;
  activeShopId: string;
  activeShop: WorkspaceStore | null;
  setActiveShopId: (shopId: string) => void;
  refresh: () => Promise<void>;
};

const STORAGE_KEY = "general-shop-active-shop";

const WorkspaceContext = createContext<WorkspaceContextValue | null>(null);

export function WorkspaceProvider({ children }: { children: ReactNode }) {
  const [status, setStatus] = useState<WorkspaceContextValue["status"]>("loading");
  const [account, setAccount] = useState<WorkspaceAccount | null>(null);
  const [mfaVerifiedAt, setMfaVerifiedAt] = useState<string | null>(null);
  const [activeShopId, setActiveShopIdState] = useState("");

  const refresh = useCallback(async () => {
    try {
      const response = await fetch("/api/v1/me", {
        cache: "no-store",
        credentials: "same-origin",
      });
      if (response.status === 401 || response.status === 403) {
        setStatus("anonymous");
        setAccount(null);
        setMfaVerifiedAt(null);
        return;
      }
      if (!response.ok) {
        throw new Error("Could not load the current account.");
      }
      const result = (await response.json()) as {
        user?: WorkspaceAccount;
        session?: { mfaVerifiedAt?: string | null };
      };
      if (!result.user) throw new Error("Invalid account response.");
      setAccount(result.user);
      setMfaVerifiedAt(result.session?.mfaVerifiedAt ?? null);
      setStatus("authenticated");
      setActiveShopIdState((current) => {
        const stored =
          current ||
          (typeof window !== "undefined" ? window.localStorage.getItem(STORAGE_KEY) : "") ||
          "";
        const valid = result.user?.stores.some((store) => store.id === stored)
          ? stored
          : result.user?.stores[0]?.id ?? "";
        if (valid && typeof window !== "undefined") {
          window.localStorage.setItem(STORAGE_KEY, valid);
        }
        return valid;
      });
    } catch {
      setStatus("error");
    }
  }, []);

  useEffect(() => {
    void refresh();
    const onFocus = () => void refresh();
    window.addEventListener("general-shop:refresh-workspace", onFocus);
    return () => window.removeEventListener("general-shop:refresh-workspace", onFocus);
  }, [refresh]);

  const setActiveShopId = useCallback((shopId: string) => {
    setActiveShopIdState(shopId);
    if (typeof window !== "undefined") {
      window.localStorage.setItem(STORAGE_KEY, shopId);
      window.dispatchEvent(new CustomEvent("general-shop:shop-changed", { detail: shopId }));
    }
  }, []);

  const value = useMemo<WorkspaceContextValue>(() => {
    const stores = account?.stores ?? [];
    const activeShop =
      stores.find((store) => store.id === activeShopId) ??
      stores.find((store) => store.id === activeShopId) ??
      null;
    return {
      status,
      account,
      mfaVerifiedAt,
      activeShopId,
      activeShop: activeShop ?? stores[0] ?? null,
      setActiveShopId,
      refresh,
    };
  }, [account, activeShopId, mfaVerifiedAt, refresh, setActiveShopId, status]);

  return <WorkspaceContext.Provider value={value}>{children}</WorkspaceContext.Provider>;
}

export function useWorkspace() {
  const context = useContext(WorkspaceContext);
  if (!context) {
    throw new Error("useWorkspace must be used inside WorkspaceProvider.");
  }
  return context;
}

export function useActiveShopId(shops: { id: string }[]) {
  const { activeShopId, setActiveShopId } = useWorkspace();
  const key = shops.map((shop) => shop.id).join(",");
  const preferred = shops.some((shop) => shop.id === activeShopId)
    ? activeShopId
    : shops[0]?.id ?? "";
  const [shopId, setShopId] = useState(preferred);

  useEffect(() => {
    if (preferred && preferred !== shopId) {
      setShopId(preferred);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, activeShopId]);

  function selectShop(nextId: string) {
    setShopId(nextId);
    setActiveShopId(nextId);
  }

  return [shopId, selectShop] as const;
}
