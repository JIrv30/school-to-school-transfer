import React, { useEffect, useState } from "react";
import { supabase } from "../lib/supabase";
import { useNavigate } from "react-router-dom";

/**
 * Login.jsx — Google‑only sign in (Supabase OAuth)
 * ------------------------------------------------------------
 * • Single, clean login screen with Google button
 * • Redirects to /transfer/review once signed in
 * • Includes Sign out if already authenticated
 *
 * Save as: src/routes/Login.jsx
 */

export default function Login() {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [user, setUser] = useState(null);
  const navigate = useNavigate();

  // Read session on mount and subscribe to changes
  useEffect(() => {
    let mounted = true;
    supabase.auth.getSession().then(({ data }) => {
      if (!mounted) return;
      setUser(data.session?.user ?? null);
      if (data.session?.user) {
        navigate("/transfer/review", { replace: true });
      }
    });

    const { data: sub } = supabase.auth.onAuthStateChange((_event, session) => {
      setUser(session?.user ?? null);
      if (session?.user) navigate("/transfer/review", { replace: true });
    });

    return () => {
      mounted = false;
      sub.subscription?.unsubscribe?.();
    };
  }, [navigate]);

  async function signInWithGoogle() {
    try {
      setError(null);
      setLoading(true);
      const { error } = await supabase.auth.signInWithOAuth({
        provider: "google",
        options: {
          redirectTo: `${window.location.origin}/transfer/review`, // send user back to your app root after OAuth
          queryParams: { prompt: "select_account" },
        },
      });
      if (error) throw error;
      // User will be redirected; no need to do anything else here.
    } catch (err) {
      setError(err?.message || "Unable to start Google sign‑in.");
      setLoading(false);
    }
  }

  async function signOut() {
    await supabase.auth.signOut();
    setUser(null);
  }

  return (
    <div className="min-h-[100svh] w-full bg-gradient-to-b from-slate-50 to-slate-100 text-slate-900 antialiased">
      <div className="pointer-events-none fixed inset-x-0 top-0 h-24 bg-gradient-to-b from-white/80 to-transparent" />

      <main className="mx-auto flex min-h-[100svh] max-w-md flex-col items-center justify-center gap-6 px-6 py-16 text-center">
        <div className="space-y-4">
          <LogoMark className="mx-auto h-10 w-10 text-slate-900" />
          <h1 className="text-3xl font-semibold tracking-tight">Sign in</h1>
          <p className="text-slate-600">Use your school Google account to continue.</p>
        </div>

        {error && (
          <div className="w-full max-w-sm rounded-2xl border border-rose-200 bg-rose-50/80 p-3 text-rose-800">
            <p className="text-sm">{error}</p>
          </div>
        )}

        {user ? (
          <div className="space-y-3">
            <p className="text-sm text-slate-600">Signed in as <span className="font-medium text-slate-900">{user.email}</span></p>
            <div className="flex items-center justify-center gap-3">
              <button
                onClick={() => navigate("/transfer/review")}
                className="rounded-2xl border border-slate-900/10 bg-slate-900 px-5 py-2.5 text-sm font-semibold text-white shadow-md shadow-slate-900/10"
              >
                Go to Inbox
              </button>
              <button
                onClick={signOut}
                className="rounded-2xl border border-slate-200 bg-white px-5 py-2.5 text-sm font-semibold text-slate-800 shadow-sm"
              >
                Sign out
              </button>
            </div>
          </div>
        ) : (
          <button
            onClick={signInWithGoogle}
            disabled={loading}
            className="inline-flex w-full max-w-sm items-center justify-center gap-3 rounded-2xl border border-slate-300/80 bg-white px-5 py-3 text-sm font-semibold text-slate-900 shadow-sm transition active:scale-[0.99] disabled:opacity-60"
          >
            {loading ? <SpinnerIcon className="h-4 w-4 animate-spin" /> : <GoogleIcon className="h-5 w-5" />}
            {loading ? "Redirecting…" : "Continue with Google"}
          </button>
        )}

        <p className="mt-8 text-xs text-slate-500">By continuing, you agree to the appropriate use policies of your trust.</p>
      </main>
    </div>
  );
}

// --- Icons ---
function LogoMark(props) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" {...props}>
      <path d="M12 3l8 4.5v9L12 21 4 16.5v-9L12 3z" />
      <path d="M12 8v8" />
      <path d="M8 10l4 2 4-2" />
    </svg>
  );
}

function SpinnerIcon(props) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" {...props}>
      <circle cx="12" cy="12" r="9" opacity=".25" />
      <path d="M21 12a9 9 0 0 1-9 9" />
    </svg>
  );
}

function GoogleIcon(props) {
  // simple G glyph (outline)
  return (
    <svg viewBox="0 0 533.5 544.3" xmlns="http://www.w3.org/2000/svg" {...props}>
      <path d="M533.5 278.4c0-18.6-1.5-37-4.6-54.8H272v103.7h147c-6.4 34.6-26 63.9-55.5 83.5v69.3h89.6c52.4-48.3 80.4-119.3 80.4-201.7z" fill="#4285F4"/>
      <path d="M272 544.3c73.5 0 135.3-24.3 180.4-66.1l-89.6-69.3c-24.9 16.7-56.7 26.4-90.8 26.4-69.7 0-128.8-47-150-110.3h-93.4v69.7C73.1 492.7 166.4 544.3 272 544.3z" fill="#34A853"/>
      <path d="M122 324.9c-10.5-31.4-10.5-65.2 0-96.6V158.6H28.6c-37.6 74.9-37.6 163.9 0 238.8L122 324.9z" fill="#FBBC05"/>
      <path d="M272 107.7c39.9-.6 78.3 14.7 107.2 42.7l80.1-80.1C407.1 26.2 341.4-.3 272 0 166.4 0 73.1 51.6 28.6 158.6l93.4 69.7C143.2 165.1 202.3 107.7 272 107.7z" fill="#EA4335"/>
    </svg>
  );
}
