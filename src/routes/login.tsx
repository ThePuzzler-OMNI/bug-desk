import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import {
  consumeKingdomHandoff,
  kingdomSignInUrl,
  shortKingdomName,
} from "@/lib/auth/kingdom";
import { useCurrentUserState } from "@/lib/auth/use-current-user";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

export const Route = createFileRoute("/login")({
  component: LoginPage,
});

function LoginPage() {
  const { user, isPending } = useCurrentUserState();
  const [handoffError, setHandoffError] = useState<string | null>(null);
  const [signInHref, setSignInHref] = useState(
    "https://onemissionnetworkandinstitute.org/api/kingdom/handoff/start?return=https%3A%2F%2Fbug-desk.vercel.app%2Flogin",
  );

  useEffect(() => {
    setSignInHref(kingdomSignInUrl());
    void consumeKingdomHandoff().then((result) => {
      if (result.error) setHandoffError(result.error);
    });
  }, []);

  return (
    <div className="mx-auto flex min-h-[60dvh] max-w-md items-center px-4 py-12">
      <Card className="w-full">
        <CardHeader>
          <CardTitle>Sign in</CardTitle>
          <CardDescription>
            Use your One Mission kingdom profile. Members are tagged on new
            reports. Guests can still file without signing in.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          {isPending ? (
            <div className="h-10 animate-pulse rounded-[var(--radius-sm)] bg-[var(--color-elevated)]" />
          ) : user ? (
            <p className="text-sm text-[var(--color-muted)]">
              Signed in as{" "}
              <span className="font-medium text-[var(--color-fg)]">
                {shortKingdomName(user.displayName ?? "") || "Member"}
              </span>
              .
            </p>
          ) : (
            <Button
              type="button"
              className="w-full"
              onClick={() => {
                window.location.href = signInHref;
              }}
            >
              Sign in with One Mission
            </Button>
          )}
          {handoffError ? (
            <p className="text-sm text-[var(--color-danger)]" role="alert">
              Kingdom sign-in did not finish. You can try again or continue as a
              guest.
            </p>
          ) : null}
          <Link
            to="/report"
            search={{}}
            className="block pt-2 text-center text-sm text-[var(--color-muted)] underline-offset-4 hover:underline"
          >
            Continue as guest and file a report
          </Link>
        </CardContent>
      </Card>
    </div>
  );
}
