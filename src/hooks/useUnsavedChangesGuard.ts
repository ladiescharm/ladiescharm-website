"use client";

import { useCallback, useEffect, useRef } from "react";

/**
 * Guards against losing unsaved form state on browser-level navigation —
 * closing the tab, refreshing, typing a new URL, or using the browser's own
 * back/forward buttons. Shows only the native `beforeunload` "leave site?"
 * dialog; its text and buttons are controlled by the browser.
 */
export function useUnsavedChangesGuard(isDirty: boolean) {
  const isDirtyRef = useRef(isDirty);

  useEffect(() => {
    isDirtyRef.current = isDirty;
  }, [isDirty]);

  useEffect(() => {
    const handleBeforeUnload = (e: BeforeUnloadEvent) => {
      if (!isDirtyRef.current) return;
      e.preventDefault();
      // Chrome requires returnValue to be set for the prompt to appear;
      // the string itself is ignored by every modern browser.
      e.returnValue = "";
    };
    window.addEventListener("beforeunload", handleBeforeUnload);
    return () => window.removeEventListener("beforeunload", handleBeforeUnload);
  }, []);

  const setClean = useCallback(() => {
    isDirtyRef.current = false;
  }, []);

  return { setClean };
}
