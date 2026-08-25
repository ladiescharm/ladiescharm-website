"use client";

import * as React from "react";

/**
 * Per-cell "AI rewrote this" highlight, kept in browser memory
 * (sessionStorage) so it survives navigation but not the session.
 * Key format: `${rowId}:${columnId}`.
 */

const KEY = "admin_products_cell_highlights";

function readStore(): Record<string, true> {
  if (typeof window === "undefined") return {};
  try {
    return JSON.parse(sessionStorage.getItem(KEY) ?? "{}") as Record<string, true>;
  } catch {
    return {};
  }
}

interface CellHighlightContextValue {
  isHighlighted: (rowId: string | number, columnId: string) => boolean;
}

export const CellHighlightContext = React.createContext<CellHighlightContextValue>({
  isHighlighted: () => false,
});

export function CellHighlightProvider({
  highlights,
  children,
}: {
  highlights: Record<string, true>;
  children: React.ReactNode;
}) {
  const value = React.useMemo<CellHighlightContextValue>(
    () => ({
      isHighlighted: (rowId, columnId) => Boolean(highlights[`${rowId}:${columnId}`]),
    }),
    [highlights]
  );
  return <CellHighlightContext.Provider value={value}>{children}</CellHighlightContext.Provider>;
}

export function useCellHighlights(): [
  Record<string, true>,
  (keys: string[]) => void,
  () => void,
] {
  // Lazy init reads sessionStorage directly (client-only component)
  const [highlights, setHighlights] = React.useState<Record<string, true>>(() =>
    typeof window === "undefined" ? {} : readStore()
  );

  const mark = React.useCallback((keys: string[]) => {
    setHighlights((prev) => {
      const next = { ...prev };
      for (const k of keys) next[k] = true;
      try {
        sessionStorage.setItem(KEY, JSON.stringify(next));
      } catch {}
      return next;
    });
  }, []);

  const clear = React.useCallback(() => {
    setHighlights({});
    try {
      sessionStorage.removeItem(KEY);
    } catch {}
  }, []);

  return [highlights, mark, clear];
}

export function cellHighlightKey(rowId: string | number, columnId: string): string {
  return `${rowId}:${columnId}`;
}
