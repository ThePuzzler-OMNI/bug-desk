import type { ReactNode } from "react";
import { Navigate } from "@tanstack/react-router";
import {
  KINGDOM_PROFILE_URL,
  shortKingdomName,
  startKingdomSignOut,
} from "./kingdom";
import { useCurrentUser, useCurrentUserState } from "./use-current-user";

/**
 * Auth state components — plain wrappers around `useCurrentUserState()`.
 *
 * Visitors are signed out until they complete the One Mission kingdom hub
 * handoff. While the session is still resolving, gates that care about
 * signed-out state render nothing so there's no signed-out flash on hard reload.
 */

/** Where `RedirectToSignIn` sends signed-out visitors. Create this route. */
export const SIGN_IN_PATH = "/login";

/** Render children only when a user is present. */
export function SignedIn({ children }: { children: ReactNode }) {
  const { user } = useCurrentUserState();
  return user ? <>{children}</> : null;
}

/**
 * Render children only once we KNOW the visitor is signed out (`isPending` has
 * cleared and there is no user). Hidden while the session is still loading.
 */
export function SignedOut({ children }: { children: ReactNode }) {
  const { user, isPending } = useCurrentUserState();
  if (isPending || user) return null;
  return <>{children}</>;
}

/**
 * Client-side redirect to the sign-in route (TanStack `<Navigate>` — NOT a full
 * `window.location` reload).
 */
export function RedirectToSignIn({ to = SIGN_IN_PATH }: { to?: string }) {
  return <Navigate to={to} />;
}

/**
 * Signed-in kingdom member chip + sign-out. Member fields are rendered as
 * text nodes only — never as HTML.
 */
export function UserButton() {
  const user = useCurrentUser();
  if (!user) return null;
  const fullName = user.displayName ?? "Member";
  const label = shortKingdomName(fullName) || "Member";
  return (
    <div className="flex min-w-0 items-center gap-1.5 sm:gap-2">
      <a
        href={KINGDOM_PROFILE_URL}
        target="_blank"
        rel="noopener noreferrer"
        title={fullName}
        className="max-w-[6.5rem] truncate text-sm font-medium sm:max-w-[10rem]"
      >
        {label}
      </a>
      <button
        type="button"
        onClick={() => startKingdomSignOut()}
        className="cursor-pointer whitespace-nowrap text-sm underline-offset-4 opacity-70 hover:underline"
      >
        Sign out
      </button>
    </div>
  );
}
