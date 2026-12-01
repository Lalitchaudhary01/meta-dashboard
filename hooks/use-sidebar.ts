"use client";

import { useCallback, useState, useSyncExternalStore } from "react";
import { SIDEBAR_STORAGE_KEY } from "@/lib/constants";

const SIDEBAR_CHANGE_EVENT = "connectflow:sidebar-change";

function subscribeToSidebarStore(callback: () => void): () => void {
  const handleStorage = (event: StorageEvent) => {
    if (event.key === null || event.key === SIDEBAR_STORAGE_KEY) {
      callback();
    }
  };
  window.addEventListener("storage", handleStorage);
  window.addEventListener(SIDEBAR_CHANGE_EVENT, callback);
  return () => {
    window.removeEventListener("storage", handleStorage);
    window.removeEventListener(SIDEBAR_CHANGE_EVENT, callback);
  };
}

function getSidebarSnapshot(): boolean {
  try {
    return window.localStorage.getItem(SIDEBAR_STORAGE_KEY) === "true";
  } catch {
    return false;
  }
}

function getSidebarServerSnapshot(): boolean {
  return false;
}

function writeSidebarCollapsed(next: boolean): void {
  try {
    window.localStorage.setItem(SIDEBAR_STORAGE_KEY, String(next));
  } catch {
    // Ignore storage errors in restricted browsing contexts.
  }
  window.dispatchEvent(new Event(SIDEBAR_CHANGE_EVENT));
}

export interface UseSidebarReturn {
  isCollapsed: boolean;
  isMobileOpen: boolean;
  toggleCollapsed: () => void;
  setCollapsed: (value: boolean) => void;
  openMobile: () => void;
  closeMobile: () => void;
  setMobileOpen: (open: boolean) => void;
}

export function useSidebar(): UseSidebarReturn {
  const isCollapsed = useSyncExternalStore(
    subscribeToSidebarStore,
    getSidebarSnapshot,
    getSidebarServerSnapshot
  );
  const [isMobileOpen, setIsMobileOpen] = useState(false);

  const setCollapsed = useCallback((value: boolean) => {
    writeSidebarCollapsed(value);
  }, []);

  const toggleCollapsed = useCallback(() => {
    writeSidebarCollapsed(!getSidebarSnapshot());
  }, []);

  const openMobile = useCallback(() => setIsMobileOpen(true), []);
  const closeMobile = useCallback(() => setIsMobileOpen(false), []);

  return {
    isCollapsed,
    isMobileOpen,
    toggleCollapsed,
    setCollapsed,
    openMobile,
    closeMobile,
    setMobileOpen: setIsMobileOpen,
  };
}
