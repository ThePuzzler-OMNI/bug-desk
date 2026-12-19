import { useEffect, type ReactNode } from "react";
import { consumeKingdomHandoff } from "./kingdom";

/**
 * App-wide client provider mounted once near the root (in `src/routes/__root.tsx`).
 *
 * Consumes a kingdom hub handoff hash on first load so every page can show the
 * signed-in member after returning from One Mission.
 */
export function AuthProvider({ children }: { children: ReactNode }) {
  useEffect(() => {
    void consumeKingdomHandoff();
  }, []);
  return <>{children}</>;
}
