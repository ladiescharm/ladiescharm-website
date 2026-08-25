"use client";

import { useEffect, useRef, useState } from "react";

/** Measures an element's live height so a grid can fill the remaining space. */
export function useElementHeight<T extends HTMLElement>(fallback = 600) {
  const ref = useRef<T | null>(null);
  const [height, setHeight] = useState(fallback);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const update = () => setHeight(el.clientHeight || fallback);
    update();
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => ro.disconnect();
  }, [fallback]);

  return [ref, height] as const;
}
