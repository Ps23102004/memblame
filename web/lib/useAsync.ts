"use client";

import { useEffect, useState } from "react";

export type AsyncState<T> =
  | { status: "loading" }
  | { status: "error"; error: string }
  | { status: "empty" }
  | { status: "ready"; data: T };

/**
 * Runs `fetcher` on mount (and whenever `deps` changes), turning the result
 * into a loading/error/empty/ready state every screen renders the same way.
 * `isEmpty` decides what counts as "empty" for that screen's data shape.
 */
export function useAsync<T>(fetcher: () => Promise<T>, deps: unknown[], isEmpty?: (data: T) => boolean): AsyncState<T> {
  const [state, setState] = useState<AsyncState<T>>({ status: "loading" });

  useEffect(() => {
    let cancelled = false;
    setState({ status: "loading" });
    fetcher()
      .then((data) => {
        if (cancelled) return;
        if (isEmpty?.(data)) setState({ status: "empty" });
        else setState({ status: "ready", data });
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        setState({ status: "error", error: err instanceof Error ? err.message : "Something went wrong." });
      });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);

  return state;
}
