"use client";

import { ThemeProvider as NextThemesProvider } from "next-themes";

/**
 * Class-strategy theme provider for the whole app. There is no storefront
 * toggle — the only switch lives in the admin sidebar, so customers always
 * get the default light theme while /admin can run dark.
 */
export function ThemeProvider({ children }: { children: React.ReactNode }) {
  return (
    <NextThemesProvider
      attribute="class"
      defaultTheme="light"
      enableSystem={false}
      // New storage key: browsers that stored "dark" under the old key
      // fall back to the light default instead of keeping it.
      storageKey="lc-theme"
      disableTransitionOnChange
    >
      {children}
    </NextThemesProvider>
  );
}
