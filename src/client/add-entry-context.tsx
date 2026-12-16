"use client";

import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from "react";
import type { DateStr, PaymentMode, Txn, TxnSource, TxnType } from "@/lib/types";

export interface AddEntryPrefill {
  type?: TxnType;
  amount?: number | null;
  merchant?: string | null;
  categoryId?: string | null;
  date?: DateStr;
  paymentMode?: PaymentMode;
  note?: string | null;
  source?: TxnSource;
}

export interface AddEntryRequest {
  prefill?: AddEntryPrefill;
  edit?: Txn;
  /** bumps on every open so the sheet resets its state */
  nonce: number;
}

const Ctx = createContext<{
  request: AddEntryRequest | null;
  open: (r?: Omit<AddEntryRequest, "nonce">) => void;
  close: () => void;
} | null>(null);

export function AddEntryProvider({ children }: { children: ReactNode }) {
  const [request, setRequest] = useState<AddEntryRequest | null>(null);
  const open = useCallback((r: Omit<AddEntryRequest, "nonce"> = {}) => setRequest({ ...r, nonce: Date.now() }), []);
  const close = useCallback(() => setRequest(null), []);
  const value = useMemo(() => ({ request, open, close }), [request, open, close]);
  return <Ctx value={value}>{children}</Ctx>;
}

export function useAddEntry() {
  const ctx = useContext(Ctx);
  if (!ctx) throw new Error("useAddEntry must be used inside AddEntryProvider");
  return ctx;
}
