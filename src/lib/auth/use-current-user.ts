import { useEffect, useState } from "react";
import {
  KINGDOM_AUTH_EVENT,
  consumeKingdomHandoff,
  kingdomUserId,
  readKingdomSession,
  type KingdomSession,
} from "./kingdom";

/** Normalized user shape used across the app. */
export type AppUser = {
  id: string;
  displayName: string | null;
  primaryEmail: string | null;
  profileImageUrl: string | null;
  provider: string | null;
  /** True when this is the sandbox/dev fallback (auth not configured). */
  isDevFallback: boolean;
};

/**
 * `useCurrentUserState()` result: the user plus the session-loading flag.
 */
export type CurrentUserState = {
  /** The user — `null` BOTH while the session loads and when signed out. */
  user: AppUser | null;
  /** True while the session is still resolving — don't treat `user: null` as signed out yet. */
  isPending: boolean;
};

function sessionToUser(session: KingdomSession | null): AppUser | null {
  if (!session) return null;
  return {
    id: kingdomUserId(session),
    displayName: session.name,
    primaryEmail: null,
    profileImageUrl: null,
    provider: session.prov || null,
    isDevFallback: false,
  };
}

/**
 * Current kingdom member + loading state.
 *
 * Sign-in is the One Mission hub handoff. There is no Better Auth / grok.me
 * session on this app. `user` is `null` while the handoff hash is being
 * verified and when nobody is signed in.
 */
export function useCurrentUserState(): CurrentUserState {
  const [user, setUser] = useState<AppUser | null>(null);
  const [isPending, setIsPending] = useState(true);

  useEffect(() => {
    let cancelled = false;
    const sync = () => {
      if (cancelled) return;
      setUser(sessionToUser(readKingdomSession()));
      setIsPending(false);
    };
    void consumeKingdomHandoff().then(sync, sync);
    window.addEventListener(KINGDOM_AUTH_EVENT, sync);
    window.addEventListener("storage", sync);
    return () => {
      cancelled = true;
      window.removeEventListener(KINGDOM_AUTH_EVENT, sync);
      window.removeEventListener("storage", sync);
    };
  }, []);

  return { user, isPending };
}

/**
 * Convenience view of `useCurrentUserState().user` for display (e.g.
 * `user?.displayName ?? "Guest"`). NOTE: `null` means *loading OR signed out* —
 * for redirects/guards use `useCurrentUserState()` and check `isPending`.
 */
export function useCurrentUser(): AppUser | null {
  return useCurrentUserState().user;
}
