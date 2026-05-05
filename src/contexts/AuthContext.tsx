import { createContext, useContext, useEffect, useState, useCallback } from "react";
import type { User, Session } from "@supabase/supabase-js";
import { pushAppDiagnostic } from "@/lib/utils/appDiagnostics";
import { hasCurrentPasswordRecoveryCallback } from "@/lib/auth/authRecovery";
import { hasAdminRole } from "@/lib/auth/authRoles";
import { getSupabaseClient, reportClientErrorLazy } from "@/lib/utils/runtimeModules";
import { safeStorageGetItem } from "@/lib/utils/safeStorage";

interface AuthContextType {
  user: User | null;
  session: Session | null;
  loading: boolean;
  isAdmin: boolean;
  signUp: (
    email: string,
    password: string,
    displayName?: string,
    captchaToken?: string,
    returnTo?: string,
  ) => Promise<{ error: string | null }>;
  signIn: (email: string, password: string, captchaToken?: string) => Promise<{ error: string | null }>;
  signInWithGoogle: (returnTo?: string) => Promise<{ error: string | null }>;
  signInWithDiscord: (returnTo?: string) => Promise<{ error: string | null }>;
  requestPasswordReset: (email: string, captchaToken?: string) => Promise<{ error: string | null }>;
  completePasswordRecovery: (password: string) => Promise<{ error: string | null }>;
  resendSignUpConfirmation: (email: string, captchaToken?: string, returnTo?: string) => Promise<{ error: string | null }>;
  signOut: () => Promise<void>;
  signOutOtherSessions: () => Promise<{ error: string | null }>;
  isPasswordRecovery: boolean;
  isPasswordRecoveryPending: boolean;
}

export const AuthContext = createContext<AuthContextType | null>(null);
const TURNSTILE_SITE_KEY = import.meta.env.VITE_TURNSTILE_SITE_KEY?.trim();
const AUTH_REQUEST_TIMEOUT_MS = 12000;
const ACCOUNT_NOT_SIGNED_UP_MESSAGE = "This account is not signed up yet.";
const AUTH_TIMEOUT_MESSAGE =
  "Knobb couldn't reach Supabase Auth in time. Try again in a moment. If it keeps happening, check your Supabase Auth status and URL settings.";
const AUTH_NETWORK_MESSAGE =
  "Knobb couldn't reach Supabase Auth. Check your internet connection, DNS, VPN, or firewall, then try again.";

function normalizeAuthMessage(message: string) {
  if (/timed out/i.test(message)) {
    return AUTH_TIMEOUT_MESSAGE;
  }

  if (/networkerror|failed to fetch|fetch failed|network request failed|load failed/i.test(message)) {
    return AUTH_NETWORK_MESSAGE;
  }

  if (/invalid login credentials|invalid_credentials/i.test(message)) {
    return ACCOUNT_NOT_SIGNED_UP_MESSAGE;
  }

  if (/user already registered|already exists|already been registered/i.test(message)) {
    return "An account already exists with this email. Sign in instead.";
  }

  if (/identity is already linked to another user/i.test(message)) {
    return "This Google account is already linked to another Knobb account.";
  }

  if (!/captcha/i.test(message)) return message;

  if (!TURNSTILE_SITE_KEY) {
    return "Captcha is enabled for Supabase Auth, but this build is missing VITE_TURNSTILE_SITE_KEY.";
  }

  return "Captcha verification failed. Complete the challenge again and retry.";
}

function shouldSuppressAuthDiagnostic(message: string) {
  return message === ACCOUNT_NOT_SIGNED_UP_MESSAGE;
}

function shouldSkipRemoteAuthErrorReport(message: string) {
  return (
    message === ACCOUNT_NOT_SIGNED_UP_MESSAGE ||
    message === AUTH_TIMEOUT_MESSAGE ||
    message === AUTH_NETWORK_MESSAGE
  );
}

function sanitizeReturnTo(returnTo?: string) {
  if (typeof returnTo === "string" && returnTo.startsWith("/") && !returnTo.startsWith("//")) {
    return returnTo;
  }

  return "/profile";
}

function buildAuthRedirectUrl(returnTo?: string) {
  const redirectUrl = new URL("/auth", window.location.origin);
  redirectUrl.searchParams.set("next", sanitizeReturnTo(returnTo));
  return redirectUrl.toString();
}

function getAuthCallbackCode(search: string) {
  return new URLSearchParams(search).get("code")?.trim() || null;
}

function cleanupAuthCallbackUrl() {
  if (typeof window === "undefined") return;

  const url = new URL(window.location.href);
  const paramsToClear = [
    "code",
    "error",
    "error_code",
    "error_description",
  ];

  for (const key of paramsToClear) {
    url.searchParams.delete(key);
  }

  window.history.replaceState({}, document.title, `${url.pathname}${url.search}${url.hash}`);
}

function getSupabaseProjectRef() {
  const supabaseUrl = import.meta.env.VITE_SUPABASE_URL?.trim();
  if (!supabaseUrl) return null;

  try {
    const hostname = new URL(supabaseUrl).hostname;
    if (!hostname.endsWith(".supabase.co")) return null;

    const projectRef = hostname.slice(0, hostname.indexOf(".supabase.co")).trim();
    return projectRef || null;
  } catch {
    return null;
  }
}

function getStoredSupabaseAuthKeys() {
  const projectRef = getSupabaseProjectRef();
  const keys = new Set<string>();

  if (projectRef) {
    keys.add(`sb-${projectRef}-auth-token`);
  }

  if (typeof window === "undefined") {
    return [...keys];
  }

  try {
    const storage = window.localStorage;
    for (let index = 0; index < storage.length; index += 1) {
      const key = storage.key(index);
      if (!key) continue;
      if (!key.startsWith("sb-") || !key.endsWith("-auth-token")) continue;
      if (projectRef && !key.includes(projectRef)) continue;
      keys.add(key);
    }
  } catch {
    // Ignore storage enumeration failures.
  }

  return [...keys];
}

function isStoredSessionCandidate(value: unknown): value is Session {
  if (!value || typeof value !== "object") return false;

  const candidate = value as Partial<Session> & { user?: Partial<User> | null };
  return (
    typeof candidate.access_token === "string" &&
    typeof candidate.refresh_token === "string" &&
    Boolean(candidate.user) &&
    typeof candidate.user?.id === "string"
  );
}

function extractStoredSession(value: unknown): Session | null {
  if (isStoredSessionCandidate(value)) {
    return value;
  }

  if (Array.isArray(value)) {
    for (const entry of value) {
      const session = extractStoredSession(entry);
      if (session) return session;
    }
    return null;
  }

  if (value && typeof value === "object") {
    const candidateMap = value as Record<string, unknown>;
    for (const key of ["currentSession", "session", "data"]) {
      if (!(key in candidateMap)) continue;
      const session = extractStoredSession(candidateMap[key]);
      if (session) return session;
    }
  }

  return null;
}

function readStoredSupabaseSession() {
  for (const key of getStoredSupabaseAuthKeys()) {
    const raw = safeStorageGetItem(key);
    if (!raw) continue;

    try {
      const parsed = JSON.parse(raw) as unknown;
      const session = extractStoredSession(parsed);
      if (session) return session;
    } catch {
      // Ignore malformed persisted auth state and continue scanning.
    }
  }

  return null;
}

function clearLocalSupabaseSession() {
  if (typeof window === "undefined") return;

  const projectRef = getSupabaseProjectRef();
  const storage = window.localStorage;
  const keysToRemove = new Set<string>();

  if (projectRef) {
    keysToRemove.add(`sb-${projectRef}-auth-token`);
    keysToRemove.add(`sb-${projectRef}-code-verifier`);
  }

  for (let index = 0; index < storage.length; index += 1) {
    const key = storage.key(index);
    if (!key) continue;

    const matchesSupabaseAuthKey =
      key.startsWith("sb-") &&
      (key.endsWith("-auth-token") || key.endsWith("-code-verifier"));

    if (!matchesSupabaseAuthKey) continue;
    if (projectRef && !key.includes(projectRef)) continue;
    keysToRemove.add(key);
  }

  for (const key of keysToRemove) {
    try {
      storage.removeItem(key);
    } catch {
      // Ignore storage cleanup failures and still clear React auth state.
    }
  }
}

function withAuthTimeout<T>(request: Promise<T>, label: string) {
  let timeoutId: ReturnType<typeof globalThis.setTimeout> | null = null;

  const timeoutPromise = new Promise<never>((_, reject) => {
    timeoutId = globalThis.setTimeout(() => {
      reject(new Error(`Timed out waiting for ${label} after ${AUTH_REQUEST_TIMEOUT_MS}ms`));
    }, AUTH_REQUEST_TIMEOUT_MS);
  });

  return Promise.race([request, timeoutPromise]).finally(() => {
    if (timeoutId !== null) {
      globalThis.clearTimeout(timeoutId);
    }
  });
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const recoveryCallbackPresent = hasCurrentPasswordRecoveryCallback();
  const initialStoredSession = readStoredSupabaseSession();
  const [session, setSession] = useState<Session | null>(initialStoredSession);
  const [user, setUser] = useState<User | null>(initialStoredSession?.user ?? null);
  const [loading, setLoading] = useState(() => !initialStoredSession);
  const [isPasswordRecovery, setIsPasswordRecovery] = useState(false);
  const [isPasswordRecoveryPending, setIsPasswordRecoveryPending] = useState(
    recoveryCallbackPresent,
  );
  const isAdmin = hasAdminRole(user?.app_metadata);

  const surfaceAuthFailure = useCallback((title: string, error: unknown, eventName: string) => {
    const rawMessage = error instanceof Error ? error.message : typeof error === "string" ? error : "Authentication failed";
    const message = normalizeAuthMessage(rawMessage);

    if (!shouldSuppressAuthDiagnostic(message)) {
      pushAppDiagnostic({
        level: "error",
        title,
        message,
        source: "auth",
        dedupeKey: `${eventName}:${message}`,
      });
    }
    if (!shouldSkipRemoteAuthErrorReport(message)) {
      void reportClientErrorLazy(error, eventName);
    }
    return message;
  }, []);

  const clearAuthState = useCallback(() => {
    clearLocalSupabaseSession();
    setSession(null);
    setUser(null);
    setIsPasswordRecovery(false);
    setIsPasswordRecoveryPending(false);
  }, []);

  useEffect(() => {
    let active = true;
    let unsubscribe = () => {};
    const recoveryCallbackDetected = hasCurrentPasswordRecoveryCallback();
    const authCode = typeof window === "undefined" ? null : getAuthCallbackCode(window.location.search);

    if (recoveryCallbackDetected || authCode) {
      setLoading(true);
      if (recoveryCallbackDetected) {
        setIsPasswordRecoveryPending(true);
        setIsPasswordRecovery(false);
      }
    }
    
    void (async () => {
      try {
        const supabase = await getSupabaseClient();
        if (!active) return;

        const { data: { subscription } } = supabase.auth.onAuthStateChange((event, session) => {
          setSession(session);
          setUser(session?.user ?? null);

          if (event === "PASSWORD_RECOVERY") {
            setIsPasswordRecovery(true);
            setIsPasswordRecoveryPending(false);
          } else if (event === "USER_UPDATED" || event === "SIGNED_OUT") {
            setIsPasswordRecovery(false);
            setIsPasswordRecoveryPending(false);
          }

          setLoading(false);
        });

        unsubscribe = () => subscription.unsubscribe();

        if (authCode) {
          const { data, error } = await withAuthTimeout(
            supabase.auth.exchangeCodeForSession(authCode),
            "the auth callback",
          );
          if (!active) return;

          if (error) {
            surfaceAuthFailure("Couldn't complete sign-in", error, "auth_exchange_code_failed");
          } else {
            setSession(data.session);
            setUser(data.session?.user ?? null);
          }

          cleanupAuthCallbackUrl();
        }

        const { data: { session }, error } = await withAuthTimeout(
          supabase.auth.getSession(),
          "the auth session",
        );
        if (!active) return;

        if (error) {
          surfaceAuthFailure("Couldn't restore your session", error, "auth_get_session_failed");
        }

        setSession(session);
        setUser(session?.user ?? null);
        if (!recoveryCallbackDetected || !session) {
          setIsPasswordRecoveryPending(false);
        }
      } catch (error) {
        if (!active) return;
        surfaceAuthFailure("Couldn't restore your session", error, "auth_get_session_failed");
        setIsPasswordRecoveryPending(false);
      } finally {
        if (active) setLoading(false);
      }
    })();

    return () => {
      active = false;
      unsubscribe();
    };
  }, [surfaceAuthFailure]);

  const signUp = useCallback(async (
    email: string,
    password: string,
    displayName?: string,
    captchaToken?: string,
    returnTo?: string,
  ) => {
    try {
      const supabase = await getSupabaseClient();
      const { error } = await withAuthTimeout(supabase.auth.signUp({
        email,
        password,
        options: {
          data: { display_name: displayName },
          captchaToken,
          emailRedirectTo: buildAuthRedirectUrl(returnTo),
        },
      }), "sign up");

      if (error) return { error: surfaceAuthFailure("Sign up failed", error, "auth_sign_up_failed") };
      return { error: null };
    } catch (error) {
      return { error: surfaceAuthFailure("Sign up failed", error, "auth_sign_up_failed") };
    }
  }, [surfaceAuthFailure]);

  const signIn = useCallback(async (email: string, password: string, captchaToken?: string) => {
    try {
      const supabase = await getSupabaseClient();
      const { error } = await withAuthTimeout(supabase.auth.signInWithPassword({
        email,
        password,
        options: { captchaToken },
      }), "sign in");

      if (error) return { error: surfaceAuthFailure("Sign in failed", error, "auth_sign_in_failed") };
      return { error: null };
    } catch (error) {
      return { error: surfaceAuthFailure("Sign in failed", error, "auth_sign_in_failed") };
    }
  }, [surfaceAuthFailure]);

  const signInWithGoogle = useCallback(async (returnTo = "/profile") => {
    try {
      const supabase = await getSupabaseClient();
      const { error } = await withAuthTimeout(supabase.auth.signInWithOAuth({
        provider: "google",
        options: {
          redirectTo: buildAuthRedirectUrl(returnTo),
        },
      }), "Google sign-in");

      if (error) return { error: surfaceAuthFailure("Google sign-in failed", error, "auth_google_sign_in_failed") };
      return { error: null };
    } catch (error) {
      return { error: surfaceAuthFailure("Google sign-in failed", error, "auth_google_sign_in_failed") };
    }
  }, [surfaceAuthFailure]);

  const signInWithDiscord = useCallback(async (returnTo = "/profile") => {
    try {
      const supabase = await getSupabaseClient();
      const { error } = await withAuthTimeout(supabase.auth.signInWithOAuth({
        provider: "discord",
        options: {
          redirectTo: buildAuthRedirectUrl(returnTo),
        },
      }), "Discord sign-in");

      if (error) return { error: surfaceAuthFailure("Discord sign-in failed", error, "auth_discord_sign_in_failed") };
      return { error: null };
    } catch (error) {
      return { error: surfaceAuthFailure("Discord sign-in failed", error, "auth_discord_sign_in_failed") };
    }
  }, [surfaceAuthFailure]);

  const requestPasswordReset = useCallback(async (email: string, captchaToken?: string) => {
    const redirectTo = buildAuthRedirectUrl();
    try {
      const supabase = await getSupabaseClient();
      const { error } = await withAuthTimeout(supabase.auth.resetPasswordForEmail(email, {
        redirectTo,
        captchaToken,
      }), "password reset");
      if (error) return { error: surfaceAuthFailure("Password reset failed", error, "auth_password_reset_failed") };
      return { error: null };
    } catch (error) {
      return { error: surfaceAuthFailure("Password reset failed", error, "auth_password_reset_failed") };
    }
  }, [surfaceAuthFailure]);

  const completePasswordRecovery = useCallback(async (password: string) => {
    try {
      const supabase = await getSupabaseClient();
      const { error } = await withAuthTimeout(
        supabase.auth.updateUser({ password }),
        "password recovery",
      );
      if (error) {
        return {
          error: surfaceAuthFailure(
            "Password update failed",
            error,
            "auth_password_recovery_complete_failed",
          ),
        };
      }

      setIsPasswordRecovery(false);
      setIsPasswordRecoveryPending(false);
      return { error: null };
    } catch (error) {
      return {
        error: surfaceAuthFailure(
          "Password update failed",
          error,
          "auth_password_recovery_complete_failed",
        ),
      };
    }
  }, [surfaceAuthFailure]);

  const resendSignUpConfirmation = useCallback(async (email: string, captchaToken?: string, returnTo?: string) => {
    try {
      const supabase = await getSupabaseClient();
      const { error } = await withAuthTimeout(supabase.auth.resend({
        type: "signup",
        email,
        options: {
          captchaToken,
          emailRedirectTo: buildAuthRedirectUrl(returnTo),
        },
      }), "verification email");
      if (error) return { error: surfaceAuthFailure("Verification email failed", error, "auth_resend_confirmation_failed") };
      return { error: null };
    } catch (error) {
      return { error: surfaceAuthFailure("Verification email failed", error, "auth_resend_confirmation_failed") };
    }
  }, [surfaceAuthFailure]);

  const signOut = useCallback(async () => {
    try {
      const supabase = await getSupabaseClient();
      const { error } = await withAuthTimeout(
        supabase.auth.signOut({ scope: "local" }),
        "sign out",
      );
      if (error) {
        const message = surfaceAuthFailure("Sign out failed", error, "auth_sign_out_failed");
        clearAuthState();
        pushAppDiagnostic({
          level: "warn",
          title: "Signed out locally",
          message: `Knobb cleared this device session locally after sign-out failed: ${message}`,
          source: "auth",
          dedupeKey: "auth_sign_out_local_fallback",
        });
        return;
      }
    } catch (error) {
      const message = surfaceAuthFailure("Sign out failed", error, "auth_sign_out_failed");
      clearAuthState();
      pushAppDiagnostic({
        level: "warn",
        title: "Signed out locally",
        message: `Knobb cleared this device session locally after sign-out failed: ${message}`,
        source: "auth",
        dedupeKey: "auth_sign_out_local_fallback",
      });
    }
  }, [clearAuthState, surfaceAuthFailure]);

  const signOutOtherSessions = useCallback(async () => {
    try {
      const supabase = await getSupabaseClient();
      const { error } = await withAuthTimeout(
        supabase.auth.signOut({ scope: "others" }),
        "sign out other sessions",
      );
      if (error) {
        return {
          error: surfaceAuthFailure(
            "Sign out other sessions failed",
            error,
            "auth_sign_out_other_sessions_failed",
          ),
        };
      }

      return { error: null };
    } catch (error) {
      return {
        error: surfaceAuthFailure(
          "Sign out other sessions failed",
          error,
          "auth_sign_out_other_sessions_failed",
        ),
      };
    }
  }, [surfaceAuthFailure]);

  return (
    <AuthContext.Provider
      value={{
        user,
        session,
        loading,
        isAdmin,
        signUp,
        signIn,
        signInWithGoogle,
        signInWithDiscord,
        requestPasswordReset,
        completePasswordRecovery,
        resendSignUpConfirmation,
        signOut,
        signOutOtherSessions,
        isPasswordRecovery,
        isPasswordRecoveryPending,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used inside AuthProvider");
  return ctx;
}

export function useOptionalAuth() {
  return useContext(AuthContext);
}
