import { useSyncExternalStore } from "react";
import { SESSION_EVENT } from "./auth";

function subscribe(onChange: () => void) {
  window.addEventListener(SESSION_EVENT, onChange);
  window.addEventListener("storage", onChange); // other tabs
  return () => {
    window.removeEventListener(SESSION_EVENT, onChange);
    window.removeEventListener("storage", onChange);
  };
}

function snapshot(): string {
  try {
    return `${localStorage.getItem("token") ?? ""}|${localStorage.getItem("user") ?? ""}`;
  } catch {
    return "";
  }
}

/** Re-renders the component when the session (token / user) changes. */
export function useSessionVersion(): string {
  return useSyncExternalStore(subscribe, snapshot);
}
