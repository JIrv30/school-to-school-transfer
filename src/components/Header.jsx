import React, { useEffect, useState } from "react";
import { Link, NavLink, useNavigate } from "react-router-dom";
import { supabase } from "../lib/supabase";

/**
 * Header.jsx — Apple‑style frosted header with router links + Auth
 * ---------------------------------------------------------------
 * Pages wired:
 *  - "/transfer/new"  → NewTransferForm
 *  - "/transfer/review" → ReviewTransfers
 * Adds Google auth controls: shows "Sign in" when logged out,
 * shows email + "Sign out" when logged in.
 *
 * Save as: src/components/Header.jsx
 */

export default function Header() {
  const [open, setOpen] = useState(false);
  const [user, setUser] = useState(null);
  const navigate = useNavigate();

  // Subscribe to Supabase auth state
  useEffect(() => {
    let mounted = true;
    supabase.auth.getSession().then(({ data }) => {
      if (!mounted) return;
      setUser(data.session?.user ?? null);
    });
    const { data: sub } = supabase.auth.onAuthStateChange((_event, session) => {
      setUser(session?.user ?? null);
    });
    return () => {
      mounted = false;
      sub.subscription?.unsubscribe?.();
    };
  }, []);

  const baseTab =
    "inline-flex items-center gap-1 rounded-xl px-3 py-2 text-sm font-medium transition";
  const inactive = "text-slate-600 hover:text-slate-900 hover:bg-slate-100/70";
  const active =
    "text-white bg-slate-900 shadow-sm shadow-slate-900/10 hover:bg-slate-900";

  async function handleSignOut() {
    await supabase.auth.signOut();
    navigate("/");
  }

  function handleSignIn() {
    navigate("/"); // send to Login page
  }

  return (
    <header className="sticky top-0 z-40 w-full border-b border-slate-200/80 bg-white/70 backdrop-blur supports-backdrop-blur:bg-white/60">
      <div className="mx-auto flex h-14 max-w-6xl items-center justify-between px-4 sm:h-16 sm:px-6">
        {/* Brand */}
        <Link to="/" className="group inline-flex items-center gap-2">
          <LogoMark className="h-5 w-5 text-slate-900" />
          <span className="text-sm font-semibold tracking-tight text-slate-900">
            S2S Transfers
          </span>
        </Link>

        {/* Desktop nav */}
        <nav className="hidden items-center gap-2 sm:flex">
          <NavLink
            to="/transfer/new"
            className={({ isActive }) => `${baseTab} ${isActive ? active : inactive}`}
          >
            <PlusIcon className="h-4 w-4" /> New Request
          </NavLink>
          <NavLink
            to="/transfer/review"
            className={({ isActive }) => `${baseTab} ${isActive ? active : inactive}`}
          >
            <InboxIcon className="h-4 w-4" /> Review
          </NavLink>
          <NavLink
            to="/transfer/analysis"
            className={({ isActive }) => `${baseTab} ${isActive ? active : inactive}`}
          >
            <ChartIcon className="h-4 w-4" /> Analysis
          </NavLink>
        </nav>

        {/* Right side auth (desktop) */}
        <div className="hidden items-center gap-2 sm:flex">
          {user ? (
            <>
              <span className="hidden text-sm text-slate-700 md:inline">{user.email}</span>
              <button
                onClick={handleSignOut}
                className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-800 shadow-sm"
              >
                <LogoutIcon className="h-4 w-4" />
                Sign out
              </button>
            </>
          ) : (
            <button
              onClick={handleSignIn}
              className="inline-flex items-center gap-2 rounded-xl border border-slate-900/10 bg-slate-900 px-3 py-2 text-sm font-semibold text-white shadow-sm"
            >
              <UserIcon className="h-4 w-4" />
              Sign in
            </button>
          )}
        </div>

        {/* Mobile menu button */}
        <button
          className="inline-flex items-center justify-center rounded-xl border border-slate-200 bg-white px-2.5 py-2 text-slate-700 shadow-sm sm:hidden"
          onClick={() => setOpen((v) => !v)}
          aria-expanded={open}
          aria-label="Toggle navigation"
        >
          <MenuIcon className="h-5 w-5" />
        </button>
      </div>

      {/* Mobile sheet */}
      {open && (
        <div className="border-t border-slate-200/80 bg-white/80 px-4 py-3 sm:hidden">
          <div className="flex flex-col gap-2">
            <NavLink
              to="/transfer/new"
              className={({ isActive }) =>
                `${baseTab} ${isActive ? active : inactive} w-full justify-start`
              }
              onClick={() => setOpen(false)}
            >
              <PlusIcon className="h-4 w-4" /> New Request
            </NavLink>
            <NavLink
              to="/transfer/review"
              className={({ isActive }) =>
                `${baseTab} ${isActive ? active : inactive} w-full justify-start`
              }
              onClick={() => setOpen(false)}
            >
              <InboxIcon className="h-4 w-4" /> Review
            </NavLink>
            <NavLink
              to="/transfer/analysis"
              className={({ isActive }) =>
                `${baseTab} ${isActive ? active : inactive} w-full justify-start`
              }
              onClick={() => setOpen(false)}
            >
              <ChartIcon className="h-4 w-4" /> Analysis
            </NavLink>

            {/* Auth actions (mobile) */}
            {user ? (
              <button
                onClick={() => { setOpen(false); handleSignOut(); }}
                className={`${baseTab} w-full justify-start text-rose-700 hover:bg-rose-50`}
              >
                <LogoutIcon className="h-4 w-4" /> Sign out
              </button>
            ) : (
              <button
                onClick={() => { setOpen(false); handleSignIn(); }}
                className={`${baseTab} w-full justify-start ${inactive}`}
              >
                <UserIcon className="h-4 w-4" /> Sign in
              </button>
            )}
          </div>
        </div>
      )}
    </header>
  );
}

// --- Minimal inline icons (JS) ---
function LogoMark(props) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" {...props}>
      <path d="M12 3l8 4.5v9L12 21 4 16.5v-9L12 3z" />
      <path d="M12 8v8" />
      <path d="M8 10l4 2 4-2" />
    </svg>
  );
}

function PlusIcon(props) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" {...props}>
      <path d="M12 5v14" />
      <path d="M5 12h14" />
    </svg>
  );
}

function InboxIcon(props) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" {...props}>
      <path d="M3 12l3-7h12l3 7v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-7z" />
      <path d="M3 12h6l2 3h2l2-3h6" />
    </svg>
  );
}

function ChartIcon(props) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" {...props}>
      <path d="M4 19h16" />
      <path d="M7 16V9" />
      <path d="M12 16V5" />
      <path d="M17 16v-4" />
    </svg>
  );
}

function MenuIcon(props) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" {...props}>
      <path d="M4 7h16" />
      <path d="M4 12h16" />
      <path d="M4 17h16" />
    </svg>
  );
}

function UserIcon(props) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" {...props}>
      <circle cx="12" cy="8" r="4" />
      <path d="M4 20c0-4 4-6 8-6s8 2 8 6" />
    </svg>
  );
}

function LogoutIcon(props) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" {...props}>
      <path d="M15 3h4a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-4" />
      <path d="M10 17l5-5-5-5" />
      <path d="M15 12H3" />
    </svg>
  );
}
