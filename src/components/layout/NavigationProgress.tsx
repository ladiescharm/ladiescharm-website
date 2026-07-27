"use client";

import {
  createContext,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";

interface NavigationProgressContextValue {
  setActive: (key: string, active: boolean) => void;
}

const NavigationProgressContext = createContext<
  NavigationProgressContextValue | undefined
>(undefined);

/**
 * Mounted once in the root layout. Renders a slim, animated progress bar
 * across the top of the viewport whenever any registered async action
 * (login, logout, or anything else that opts in via useNavigationProgress)
 * is pending.
 *
 * A single global bar — rather than a spinner next to whichever button was
 * clicked — is the better fit here because the visible change from login/
 * logout usually lands somewhere else entirely (Header's avatar, the admin
 * link, cart/wishlist contents), not next to the button itself.
 *
 * Tracks active keys in a Set (via a ref, so re-registering doesn't cause
 * extra renders) rather than a single boolean, so more than one pending
 * action (unlikely, but e.g. two LogoutButton instances mounted at once)
 * doesn't cause one to finishing early hide the bar for the other.
 */
export function NavigationProgressProvider({
  children,
}: {
  children: ReactNode;
}) {
  const activeKeys = useRef(new Set<string>());
  const [isActive, setIsActive] = useState(false);

  const setActive = (key: string, active: boolean) => {
    if (active) {
      activeKeys.current.add(key);
    } else {
      activeKeys.current.delete(key);
    }
    setIsActive(activeKeys.current.size > 0);
  };

  return (
    <NavigationProgressContext.Provider value={{ setActive }}>
      {children}
      <div
        aria-hidden
        className={`pointer-events-none fixed inset-x-0 top-0 z-[60] h-0.5 overflow-hidden bg-blush transition-opacity duration-200 ${
          isActive ? "opacity-100" : "opacity-0"
        }`}
      >
        <div className="h-full w-1/3 bg-rose-petal animate-progress-bar" />
      </div>
    </NavigationProgressContext.Provider>
  );
}

/**
 * Registers `active` under `key` with the shared progress bar for as long
 * as the calling component is mounted and `active` is true. Pass a stable,
 * per-instance key (e.g. from React's useId()) if more than one instance
 * of the calling component could ever be mounted simultaneously.
 */
export function useNavigationProgress(key: string, active: boolean) {
  const ctx = useContext(NavigationProgressContext);
  if (!ctx) {
    throw new Error(
      "useNavigationProgress must be used within a NavigationProgressProvider"
    );
  }
  const { setActive } = ctx;

  useEffect(() => {
    setActive(key, active);
    return () => setActive(key, false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, active]);
}
