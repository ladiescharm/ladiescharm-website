"use client";

import { useCallback, useEffect, useRef, useState } from "react";

/**
 * Guards against losing unsaved form state.
 *
 * Covers two separate escape routes, since Next.js's App Router doesn't
 * intercept navigation the way `next/router`'s `routeChangeStart` used to:
 *
 * 1. Browser-level navigation — closing the tab, refreshing, typing a new
 *    URL, or using the browser's own back/forward buttons. This is handled
 *    by the native `beforeunload` event, which shows the browser's own
 *    "leave site?" dialog. We can't customize that dialog's text or button
 *    labels — that's a browser security restriction, not something any
 *    library works around — so it will say something generic like "Changes
 *    you made may not be saved."
 *
 * 2. In-app navigation — clicking a sidebar link, breadcrumb, or calling
 *    `router.push()`. App Router has no equivalent to the old
 *    `routeChangeStart` event, so this is done by intercepting clicks on
 *    same-document anchor tags at the document level before Next's Link
 *    component gets to handle them, and by wrapping any programmatic
 *    `router.push`/`router.back()` calls the form itself wants to make
 *    (e.g. the Cancel button, or redirecting after a successful save).
 *
 * Usage:
 *   const { guardedPush, guardedBack, ConfirmDialog } = useUnsavedChangesGuard(isDirty);
 *   ...
 *   <button onClick={() => guardedBack()}>Cancel</button>
 *   ...
 *   {ConfirmDialog}
 */
export function useUnsavedChangesGuard(isDirty: boolean) {
  const [pendingAction, setPendingAction] = useState<(() => void) | null>(null);
  const isDirtyRef = useRef(isDirty);
  isDirtyRef.current = isDirty;

  // 1. Native browser navigation (refresh, close tab, typed URL, browser
  // back/forward). The browser controls the dialog's copy entirely.
  useEffect(() => {
    const handleBeforeUnload = (e: BeforeUnloadEvent) => {
      if (!isDirtyRef.current) return;
      e.preventDefault();
      // Chrome requires returnValue to be set for the prompt to appear;
      // the string itself is ignored by every modern browser.
      e.returnValue = "";
      return "";
    };
    window.addEventListener("beforeunload", handleBeforeUnload);
    return () => window.removeEventListener("beforeunload", handleBeforeUnload);
  }, []);

  // 2. In-app link clicks anywhere in the document (sidebar nav, breadcrumbs,
  // "back to list" links, etc). Capture-phase click listener so we get a shot
  // at the event before Next's <Link> triggers client-side navigation.
  useEffect(() => {
    const handleDocumentClick = (e: MouseEvent) => {
      if (!isDirtyRef.current) return;
      if (e.defaultPrevented) return;
      // Ignore modified clicks (open in new tab, etc) — those don't
      // navigate away from this tab, so there's nothing to guard.
      if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;

      const anchor = (e.target as HTMLElement)?.closest("a[href]") as HTMLAnchorElement | null;
      if (!anchor) return;
      // Only guard same-document navigations; let external links, mailto:,
      // downloads, and target="_blank" behave normally.
      if (anchor.target && anchor.target !== "_self") return;
      if (anchor.hasAttribute("download")) return;
      const href = anchor.getAttribute("href") ?? "";
      if (!href || href.startsWith("#") || href.startsWith("mailto:") || href.startsWith("tel:")) return;

      let destinationUrl: URL;
      try {
        destinationUrl = new URL(href, window.location.href);
      } catch {
        return;
      }
      if (destinationUrl.origin !== window.location.origin) return;
      // Clicking a link to the exact same page (e.g. re-clicking the
      // current sidebar item) isn't a navigation away from unsaved work.
      if (destinationUrl.href === window.location.href) return;

      e.preventDefault();
      e.stopPropagation();
      setPendingAction(() => () => {
        window.location.assign(destinationUrl.href);
      });
    };

    document.addEventListener("click", handleDocumentClick, true);
    return () => document.removeEventListener("click", handleDocumentClick, true);
  }, []);

  // Wraps a programmatic navigation (router.push, router.back, a redirect
  // after save) so the same confirm dialog covers it. Call this instead of
  // calling the router directly from anywhere unsaved changes might exist.
  const guardedNavigate = useCallback(
    (navigate: () => void) => {
      if (!isDirtyRef.current) {
        navigate();
        return;
      }
      setPendingAction(() => navigate);
    },
    []
  );

  const confirmLeave = useCallback(() => {
    const action = pendingAction;
    setPendingAction(null);
    action?.();
  }, [pendingAction]);

  const cancelLeave = useCallback(() => {
    setPendingAction(null);
  }, []);

  const setClean = useCallback(() => {
    isDirtyRef.current = false;
  }, []);

  return {
    /** True while the "leave without saving?" dialog should be visible. */
    isConfirmOpen: pendingAction !== null,
    /** Call to leave anyway, discarding changes. */
    confirmLeave,
    /** Call to stay on the page and dismiss the dialog. */
    cancelLeave,
    /** Wrap any router.push/back/redirect call that should respect dirty state. */
    guardedNavigate,
    /** Manually clear the dirty state before navigating. */
    setClean,
  };
}