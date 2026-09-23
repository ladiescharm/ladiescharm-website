"use client";

import {
  createContext,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";

interface HeaderState {
  title: string;
  subtitle?: string;
  actions?: ReactNode;
}

const HeaderContext = createContext<{
  header: HeaderState | null;
  setHeader: (h: HeaderState | null) => void;
}>({
  header: null,
  setHeader: () => {},
});

// <AdminHeaderProvider> is mounted once in the admin layout as the first child
// of <main> (the single scroll container). It renders THE sticky header bar for
// every admin page; individual pages just declare their title/subtitle/actions
// via <AdminPageHeader>, which registers here instead of in the page.
export function AdminHeaderProvider({ children }: { children: ReactNode }) {
  const [header, setHeader] = useState<HeaderState | null>(null);

  return (
    <HeaderContext.Provider value={{ header, setHeader }}>
      <div className="hidden md:flex sticky top-0 z-30 flex shrink-0 items-center justify-between gap-4 border-b border-border bg-background px-6 h-20">
        <div>
          <h1 className="text-xl font-semibold text-foreground mb-1">
            {header?.title ?? ""}
          </h1>
          {header?.subtitle && (
            <p className="text-sm text-muted-foreground">{header.subtitle}</p>
          )}
        </div>
        {header?.actions && (
          <div className="flex flex-wrap items-center gap-3">{header.actions}</div>
        )}
      </div>
      {children}
    </HeaderContext.Provider>
  );
}

// Pages declare their header content with the same props as before. Renders
// nothing here — the bar lives in the layout's provider.
export function AdminPageHeader({
  title,
  subtitle,
  actions,
}: {
  title: string;
  subtitle?: string;
  actions?: ReactNode;
}) {
  const { setHeader } = useContext(HeaderContext);
  const last = useRef<HeaderState | null>(null);

  useEffect(() => {
    const next = { title, subtitle, actions };
    last.current = next;
    setHeader(next);
    return () => {
      if (last.current === next) setHeader(null);
    };
    // `actions` is included so the header re-registers whenever the page's
    // action buttons change identity (e.g. a tab/segmented control whose
    // active value just changed) — otherwise the bar shown here goes stale
    // and keeps rendering whatever was passed in on the very first commit.
  }, [title, subtitle, actions, setHeader]);

  return null;
}