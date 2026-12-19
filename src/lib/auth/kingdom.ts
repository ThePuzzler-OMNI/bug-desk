/**
 * One Mission kingdom hub handoff — sister-site client for Bug Desk.
 *
 * The hub cannot share cookies with bug-desk.vercel.app, so a signed-in
 * kingdom member is introduced with a short HMAC token in the URL hash:
 *   GET  {hub}/api/kingdom/handoff/start?return=<absolute https URL>
 *   POST {hub}/api/kingdom/handoff/verify   body JSON {token}
 *        Content-Type: text/plain  (skips Azure SWA's broken OPTIONS preflight)
 *   GET  {hub}/api/kingdom/handoff/signout?return=<absolute https URL>
 *
 * Session is display + report tagging only. No hub secret lives in this app.
 * The handoff token is never written to storage, the DOM, or the console.
 */

export const KINGDOM_HUB = "https://onemissionnetworkandinstitute.org";
export const KINGDOM_VERIFY_URL = `${KINGDOM_HUB}/api/kingdom/handoff/verify`;
export const KINGDOM_PROFILE_URL = `${KINGDOM_HUB}/profile.html`;
export const KINGDOM_SESSION_KEY = "omni_kingdom_session";
export const KINGDOM_SESSION_MS = 14 * 24 * 60 * 60 * 1000;
export const KINGDOM_AUTH_EVENT = "omni-kingdom-auth";

const HASH_TOKEN = "omni_handoff";
const HASH_ERROR = "omni_handoff_error";

export type KingdomSession = {
  name: string;
  prov: string;
  sub: string | null;
  exp_local: number;
};

export type KingdomHandoffResult = {
  session: KingdomSession | null;
  error: string | null;
};

function emitAuthChange(): void {
  if (typeof window === "undefined") return;
  window.dispatchEvent(new Event(KINGDOM_AUTH_EVENT));
}

function safeStorage(): Storage | null {
  if (typeof window === "undefined") return null;
  try {
    const store = window.localStorage;
    const probe = "__omni_kingdom_probe";
    store.setItem(probe, "1");
    store.removeItem(probe);
    return store;
  } catch {
    return null;
  }
}

export function currentReturnUrl(
  loc: Pick<Location, "origin" | "pathname" | "search"> | undefined = typeof window ===
  "undefined"
    ? undefined
    : window.location,
): string {
  if (!loc) return "https://bug-desk.vercel.app/";
  return `${loc.origin}${loc.pathname}${loc.search}`;
}

export function kingdomSignInUrl(returnUrl = currentReturnUrl()): string {
  return `${KINGDOM_HUB}/api/kingdom/handoff/start?return=${encodeURIComponent(returnUrl)}`;
}

export function kingdomSignOutUrl(returnUrl = currentReturnUrl()): string {
  return `${KINGDOM_HUB}/api/kingdom/handoff/signout?return=${encodeURIComponent(returnUrl)}`;
}

export function sanitizeKingdomName(raw: unknown): string {
  let name = String(raw ?? "")
    .split("")
    .filter((ch) => {
      const code = ch.charCodeAt(0);
      return code >= 32 && code !== 127;
    })
    .join("")
    .replace(/\s+/g, " ")
    .trim();
  if (name.includes("@")) name = name.split("@")[0] ?? "";
  name = name.replace(/[<>"'`]/g, "").slice(0, 80).trim();
  return name;
}

export function shortKingdomName(name: string): string {
  const clean = sanitizeKingdomName(name);
  if (!clean) return "";
  const first = clean.split(" ")[0] ?? "";
  if (!first) return "";
  return first.length > 18 ? `${first.slice(0, 17)}…` : first;
}

export function kingdomUserId(session: KingdomSession): string {
  if (session.sub && /^[a-z]+:[A-Za-z0-9._:-]{1,180}$/.test(session.sub)) {
    return session.sub.slice(0, 200);
  }
  const prov = session.prov.replace(/[^a-z]/g, "").slice(0, 20) || "kingdom";
  const slug = sanitizeKingdomName(session.name)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 60);
  return `kingdom:${prov}:${slug || "member"}`;
}

function decodeHashPart(value: string): string {
  const v = value.replace(/\+/g, "%2B");
  try {
    return decodeURIComponent(v);
  } catch {
    return value;
  }
}

export function readHandoffHash(hash: string): {
  token: string;
  error: string;
  saw: boolean;
} {
  let raw = String(hash || "");
  if (raw.startsWith("#")) raw = raw.slice(1);
  const out = { token: "", error: "", saw: false };
  if (!raw || raw.indexOf("omni_handoff") === -1) return out;
  for (const part of raw.split("&")) {
    if (!part) continue;
    const eq = part.indexOf("=");
    const key = decodeHashPart(eq === -1 ? part : part.slice(0, eq));
    const val = decodeHashPart(eq === -1 ? "" : part.slice(eq + 1));
    if (key === HASH_TOKEN) {
      out.saw = true;
      out.token = val;
    } else if (key === HASH_ERROR) {
      out.saw = true;
      out.error = val;
    }
  }
  return out;
}

export function urlWithoutHandoffHash(
  loc: Pick<Location, "pathname" | "search" | "hash">,
): string {
  let raw = String(loc.hash || "");
  if (raw.startsWith("#")) raw = raw.slice(1);
  const kept: string[] = [];
  if (raw) {
    for (const part of raw.split("&")) {
      if (!part) continue;
      const eq = part.indexOf("=");
      const key = decodeHashPart(eq === -1 ? part : part.slice(0, eq));
      if (key === HASH_TOKEN || key === HASH_ERROR) continue;
      kept.push(part);
    }
  }
  return `${loc.pathname}${loc.search}${kept.length ? `#${kept.join("&")}` : ""}`;
}

/** Drop the handoff hash immediately so the token does not linger in the URL. */
export function stripHandoffHash(): void {
  if (typeof window === "undefined") return;
  const parsed = readHandoffHash(window.location.hash);
  if (!parsed.saw) return;
  const next = urlWithoutHandoffHash(window.location);
  try {
    window.history.replaceState(window.history.state, "", next);
  } catch {
    /* keep going; the token still must not be logged */
  }
}

function parseStoredSession(raw: string | null, now: number): KingdomSession | null {
  if (!raw) return null;
  let data: unknown;
  try {
    data = JSON.parse(raw);
  } catch {
    return null;
  }
  if (!data || typeof data !== "object") return null;
  const rec = data as Record<string, unknown>;
  const name = sanitizeKingdomName(rec.name);
  if (!name) return null;
  const exp = Number(rec.exp_local);
  if (!Number.isFinite(exp) || exp <= now) return null;
  const prov =
    typeof rec.prov === "string" ? rec.prov.replace(/[^a-z]/g, "").slice(0, 20) : "";
  const sub =
    typeof rec.sub === "string" && rec.sub.length > 0 && rec.sub.length <= 200
      ? rec.sub
      : null;
  return { name, prov, sub, exp_local: exp };
}

export function readKingdomSession(now = Date.now()): KingdomSession | null {
  const store = safeStorage();
  if (!store) return memorySession && memorySession.exp_local > now ? memorySession : null;
  let raw: string | null = null;
  try {
    raw = store.getItem(KINGDOM_SESSION_KEY);
  } catch {
    raw = null;
  }
  const parsed = parseStoredSession(raw, now);
  if (raw && !parsed) {
    clearKingdomSession();
    return null;
  }
  if (parsed) {
    memorySession = parsed;
    return parsed;
  }
  if (memorySession && memorySession.exp_local > now) return memorySession;
  return null;
}

let memorySession: KingdomSession | null = null;

export function writeKingdomSession(session: KingdomSession): void {
  memorySession = session;
  const store = safeStorage();
  if (store) {
    try {
      store.setItem(KINGDOM_SESSION_KEY, JSON.stringify(session));
    } catch {
      /* private mode — memory session still paints this page */
    }
  }
  emitAuthChange();
}

export function clearKingdomSession(): void {
  memorySession = null;
  const store = safeStorage();
  if (store) {
    try {
      store.removeItem(KINGDOM_SESSION_KEY);
    } catch {
      /* ignore */
    }
  }
  emitAuthChange();
}

function decodeTokenSubject(token: string): string | null {
  const i = token.lastIndexOf(".");
  if (i < 10) return null;
  const body = token.slice(0, i);
  try {
    const pad = body.length % 4 === 0 ? "" : "=".repeat(4 - (body.length % 4));
    const json = atob(body.replace(/-/g, "+").replace(/_/g, "/") + pad);
    const payload = JSON.parse(json) as { sub?: unknown };
    if (typeof payload.sub !== "string") return null;
    if (!/^(microsoft|google|x):[A-Za-z0-9._:-]{1,180}$/.test(payload.sub)) {
      return null;
    }
    return payload.sub;
  } catch {
    return null;
  }
}

async function verifyHandoffToken(token: string): Promise<{
  ok: boolean;
  name: string;
  prov: string;
}> {
  const res = await fetch(KINGDOM_VERIFY_URL, {
    method: "POST",
    headers: {
      // CORS-safelisted so the browser skips Azure SWA's broken OPTIONS preflight.
      "Content-Type": "text/plain",
      Accept: "application/json",
    },
    credentials: "omit",
    mode: "cors",
    cache: "no-store",
    body: JSON.stringify({ token }),
  });
  if (!res.ok) return { ok: false, name: "", prov: "" };
  let body: unknown;
  try {
    body = await res.json();
  } catch {
    return { ok: false, name: "", prov: "" };
  }
  if (!body || typeof body !== "object") return { ok: false, name: "", prov: "" };
  const rec = body as Record<string, unknown>;
  if (rec.ok !== true) return { ok: false, name: "", prov: "" };
  const name = sanitizeKingdomName(rec.name);
  if (!name) return { ok: false, name: "", prov: "" };
  const prov =
    typeof rec.prov === "string" ? rec.prov.replace(/[^a-z]/g, "").slice(0, 20) : "";
  return { ok: true, name, prov };
}

let consumeTask: Promise<KingdomHandoffResult> | null = null;

/**
 * Read `#omni_handoff=`, strip it from the URL immediately, then verify with
 * the hub. Safe to call more than once; later calls share the first task.
 */
export function consumeKingdomHandoff(): Promise<KingdomHandoffResult> {
  if (typeof window === "undefined") {
    return Promise.resolve({ session: readKingdomSession(), error: null });
  }
  if (consumeTask) return consumeTask;
  consumeTask = (async () => {
    const parsed = readHandoffHash(window.location.hash);
    if (!parsed.saw) {
      return { session: readKingdomSession(), error: null };
    }
    const token = parsed.token;
    const error = parsed.error || null;
    stripHandoffHash();
    if (!token) {
      return { session: readKingdomSession(), error };
    }
    try {
      const verified = await verifyHandoffToken(token);
      if (!verified.ok) {
        return { session: readKingdomSession(), error: error ?? "verify_failed" };
      }
      const session: KingdomSession = {
        name: verified.name,
        prov: verified.prov,
        sub: decodeTokenSubject(token),
        exp_local: Date.now() + KINGDOM_SESSION_MS,
      };
      writeKingdomSession(session);
      return { session, error: null };
    } catch {
      return { session: readKingdomSession(), error: error ?? "verify_failed" };
    }
  })();
  return consumeTask;
}

export function startKingdomSignIn(returnUrl = currentReturnUrl()): void {
  if (typeof window === "undefined") return;
  window.location.href = kingdomSignInUrl(returnUrl);
}

export function startKingdomSignOut(returnUrl = currentReturnUrl()): void {
  if (typeof window === "undefined") return;
  clearKingdomSession();
  window.location.href = kingdomSignOutUrl(returnUrl);
}
