"use client";
import { useCallback, useEffect, useState } from "react";
export function useMovementDraft(key: string) {
  const [snapshot, setSnapshot] = useState<{
    key: string;
    values: Record<string, string>;
  }>({ key: "", values: {} });
  useEffect(() => {
    const timer = window.setTimeout(() => {
      let values: Record<string, string> = {};
      try {
        const saved = JSON.parse(sessionStorage.getItem(key) || "null");
        if (
          saved?.expires > Date.now() &&
          saved.values &&
          typeof saved.values === "object"
        )
          values = Object.fromEntries(
            Object.entries(saved.values).filter(
              (entry): entry is [string, string] =>
                typeof entry[1] === "string",
            ),
          );
        else sessionStorage.removeItem(key);
      } catch {}
      setSnapshot({ key, values });
    }, 0);
    return () => window.clearTimeout(timer);
  }, [key]);
  const save = useCallback(
    (values: Record<string, string>) => {
      try {
        sessionStorage.setItem(
          key,
          JSON.stringify({ expires: Date.now() + 7 * 86400000, values }),
        );
      } catch {}
    },
    [key],
  );
  const clear = useCallback(() => {
    try {
      sessionStorage.removeItem(key);
    } catch {}
    setSnapshot({ key, values: {} });
  }, [key]);
  return { values: snapshot.values, ready: snapshot.key === key, save, clear };
}
