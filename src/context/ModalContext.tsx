"use client";

import React, { createContext, useContext, ReactNode } from "react";
import { useRouter } from "next/navigation";

interface ModalContextType {
  openAuthModal: (mode?: "login" | "register") => void;
  closeAuthModal: () => void;
  openBookingModal?: (carName?: string, carPrice?: string, carImg?: string) => void;
  closeBookingModal?: () => void;
}

const ModalContext = createContext<ModalContextType | undefined>(undefined);

export function ModalProvider({ children }: { children: ReactNode }) {
  const router = useRouter();

  const openAuthModal = (mode: "login" | "register" = "login") => {
    router.push(mode === "register" ? "/account/register" : "/account/login");
  };

  const closeAuthModal = () => {};

  return (
    <ModalContext.Provider
      value={{
        openAuthModal,
        closeAuthModal,
        openBookingModal: () => {},
        closeBookingModal: () => {},
      }}
    >
      {children}
    </ModalContext.Provider>
  );
}

export function useModal() {
  const context = useContext(ModalContext);
  if (!context) {
    throw new Error("useModal must be used within a ModalProvider");
  }
  return context;
}
