import { useEffect } from "react";
import Icon from "./Icon";

// Short confirmation at the top of the screen ("Listing published"), hides itself after 3 s.
export default function Toast({ message, onDone }: { message: string; onDone: () => void }) {
  useEffect(() => {
    if (!message) return;
    const timer = setTimeout(onDone, 3000);
    return () => clearTimeout(timer);
  }, [message, onDone]);
  if (!message) return null;
  return (
    <div className="toasts" role="status" aria-live="polite">
      <div className="toast"><Icon name="circleCheck" />{message}</div>
    </div>
  );
}
