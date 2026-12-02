"use client";

import { createContext, useContext } from "react";

export const HeaderContext = createContext<{
  activeMenu: string | null;
  setActiveMenu: (menu: string | null) => void;
  useLoginCallback: boolean;
  setUseLoginCallback: (value: boolean) => void;
}>({
  activeMenu: null,
  setActiveMenu: () => {},
  useLoginCallback: false,
  setUseLoginCallback: () => {},
});

export function useHeader() {
  const context = useContext(HeaderContext);
  if (!context) {
    throw new Error("useHeader must be used within a HeaderProvider");
  }
  return context;
}

export default HeaderContext;
