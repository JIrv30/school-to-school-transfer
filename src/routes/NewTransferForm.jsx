import React, { useEffect, useMemo, useState } from "react";
import {supabase} from '../lib/supabase'
import { WORKFLOW_STAGE } from "../lib/workflow";

/**
 * NewTransferForm.jsx — v2
 * ------------------------------------------------------------
 * Adds parent contact fields (parent_name, parent_phone, parent_email)
 * and writes the initial workflow state on insert. Shows a live warning
 * if submitting after 4pm (local time).
 */

export default function NewTransferForm() {
  const [form, setForm] = useState({
    student_name: "",
    student_yg: "",
    date_of_transfer: "",
    school_requesting: "",
    notes: "",
    parent_name: "",
    parent_phone: "",
    parent_email: "",
    fsm: false,
    reasonable_adjustments: "",
  });
  const [errors, setErrors] = useState({});
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submittedId, setSubmittedId] = useState(null);
  const [submitError, setSubmitError] = useState(null);

  // Prefill requesting school from user metadata, if available
  useEffect(() => {
    supabase.auth.getUser().then(({ data }) => {
      const schoolFromMeta = data.user && data.user.user_metadata && data.user.user_metadata.school_name;
      if (!form.school_requesting) {
        const canonical = canonicalSchoolName(schoolFromMeta);
        if (canonical) setForm((f) => ({ ...f, school_requesting: canonical }));
      }
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const today = useMemo(() => new Date().toISOString().slice(0, 10), []);
  const isAfter4pmNow = useMemo(() => new Date().getHours() >= 16, []);

  // --- Validation ---
  function validate(values) {
    const e = {};
    if (!values.student_name.trim()) e.student_name = "Student name is required.";

    const yg = Number(values.student_yg);
    if (!values.student_yg) e.student_yg = "Year group is required.";
    else if (Number.isNaN(yg)) e.student_yg = "Year group must be a number.";
    else if (yg < 1 || yg > 13) e.student_yg = "Year group should be between 1 and 13.";

    if (!values.date_of_transfer) e.date_of_transfer = "Transfer date is required.";

    if (!values.school_requesting.trim()) e.school_requesting = "Requesting school is required.";

    // Optional formatting checks
    if (values.parent_email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(values.parent_email)) {
      e.parent_email = "Enter a valid email address.";
    }
    if (values.parent_phone && !/^[+()\d\s-]{7,}$/.test(values.parent_phone)) {
      e.parent_phone = "Enter a valid phone number.";
    }

    return e;
  }

  async function handleSubmit(e) {
    e.preventDefault();
    setSubmitError(null);
    const v = validate(form);
    setErrors(v);
    if (Object.keys(v).length > 0) return;

    setIsSubmitting(true);
    try {
      const payload = {
        student_name: form.student_name.trim(),
        student_yg: Number(form.student_yg),
        date_of_transfer: form.date_of_transfer,
        school_requesting: form.school_requesting.trim(),
        notes: form.notes.trim() || null,
        parent_name: form.parent_name.trim() || null,
        parent_phone: form.parent_phone.trim() || null,
        parent_email: form.parent_email.trim() || null,
        fsm: form.fsm,
        reasonable_adjustments: form.reasonable_adjustments.trim()|| null,
        status: "pending",
        workflow_stage: WORKFLOW_STAGE.SUBMITTED,
      };

      const { data, error } = await supabase
        .from("school_to_school_transfer")
        .insert(payload)
        .select("id")
        .single();

      if (error) throw error;

      setSubmittedId(data && data.id ? data.id : null);
      setForm((f) => ({
        student_name: "",
        student_yg: "",
        date_of_transfer: "",
        school_requesting: f.school_requesting,
        notes: "",
        parent_name: "",
        parent_phone: "",
        parent_email: "",
        fsm: false,
        reasonable_adjustments: "",
      }));
      setErrors({});
    } catch (err) {
      setSubmitError(err && err.message ? err.message : "Something went wrong.");
    } finally {
      setIsSubmitting(false);
    }
  }

  const inputBase =
    "block w-full rounded-2xl border border-slate-300/70 bg-white/70 px-4 py-3 text-slate-900 placeholder-slate-400 shadow-sm outline-none backdrop-blur transition focus:border-slate-900/40 focus:ring-4 focus:ring-slate-900/10";
  const labelBase = "mb-2 block text-sm font-medium text-slate-700";
  const fieldWrap = "space-y-2";
  const schoolOptions = [
    "KGA Brune Park",
    "KGA Bay House",
  ];

  return (
    <div className="min-h-[100svh] w-full bg-gradient-to-b from-slate-50 to-slate-100 text-slate-900 antialiased">
      <div className="pointer-events-none fixed inset-x-0 top-0 h-24 bg-gradient-to-b from-white/80 to-transparent"/>

      <main className="mx-auto flex max-w-3xl flex-col gap-6 px-6 py-10 sm:py-16">
        <header className="space-y-2">
          <div className="inline-flex items-center gap-3 rounded-full border border-slate-200 bg-white/70 px-3 py-1.5 shadow-sm backdrop-blur">
            <SparkleIcon className="h-4 w-4" />
            <span className="text-[13px] font-semibold tracking-tight text-slate-700">School‑to‑School Transfer</span>
          </div>
          <h1 className="text-3xl font-semibold tracking-tight sm:text-4xl">Propose a Temporary Transfer</h1>
          <p className="max-w-prose text-slate-600">Submit the key details below. Another school can review and accept if they have capacity.</p>
        </header>

        {isAfter4pmNow && (
          <div className="rounded-3xl border border-amber-200 bg-amber-50/80 p-4 text-amber-900 shadow-sm">
            <div className="flex items-start gap-3">
              <TimeIcon className="mt-0.5 h-5 w-5" />
              <div>
                <p className="font-medium">Heads up</p>
                <p className="text-sm opacity-90">Requests submitted after 4:00pm are unlikely to be actioned today as the receiving school may not have time to contact parents.</p>
              </div>
            </div>
          </div>
        )}

        {submittedId && (
          <div className="rounded-3xl border border-emerald-200 bg-emerald-50/80 p-4 text-emerald-800 shadow-sm">
            <div className="flex items-start gap-3">
              <CheckIcon className="mt-0.5 h-5 w-5" />
              <div>
                <p className="font-medium">Request submitted</p>
                {/* <p className="text-sm opacity-90">Reference ID: {submittedId}</p> */}
                {isAfter4pmNow && (
                  <p className="mt-1 text-sm opacity-90">Submitted after 4:00pm — it may be actioned next school day.</p>
                )}
              </div>
            </div>
          </div>
        )}

        {submitError && (
          <div className="rounded-3xl border border-rose-200 bg-rose-50/80 p-4 text-rose-800 shadow-sm">
            <div className="flex items-start gap-3">
              <ErrorIcon className="mt-0.5 h-5 w-5" />
              <div>
                <p className="font-medium">Couldn’t submit</p>
                <p className="text-sm opacity-90">{submitError}</p>
              </div>
            </div>
          </div>
        )}

        <form onSubmit={handleSubmit} className="rounded-3xl border border-slate-200/80 bg-white/70 p-6 shadow-xl shadow-slate-900/5 backdrop-blur-xl sm:p-8">
          <div className="grid grid-cols-1 gap-6 sm:grid-cols-2">
            <div className={fieldWrap}>
              <label className={labelBase} htmlFor="student_name">Student name</label>
              <input id="student_name" type="text" inputMode="text" autoComplete="name" className={inputBase} placeholder="e.g., Jordan Lee" value={form.student_name} onChange={(e) => setForm((f) => ({ ...f, student_name: e.target.value }))} />
              {errors.student_name && (<p className="text-sm text-rose-600">{errors.student_name}</p>)}
            </div>

            <div className={fieldWrap}>
              <label className={labelBase} htmlFor="student_yg">Year group</label>
              <input id="student_yg" type="number" min={1} max={13} step={1} className={inputBase} placeholder="e.g., 10" value={form.student_yg} onChange={(e) => setForm((f) => ({ ...f, student_yg: e.target.value }))} />
              {errors.student_yg && (<p className="text-sm text-rose-600">{errors.student_yg}</p>)}
            </div>

            <div className={fieldWrap}>
              <label className={labelBase} htmlFor="date_of_transfer">Transfer date</label>
              <input id="date_of_transfer" type="date" className={inputBase} min={today} value={form.date_of_transfer} onChange={(e) => setForm((f) => ({ ...f, date_of_transfer: e.target.value }))} />
              {errors.date_of_transfer && (<p className="text-sm text-rose-600">{errors.date_of_transfer}</p>)}
            </div>

            <div className={fieldWrap}>
              <label className={labelBase} htmlFor="school_requesting">Requesting school</label>
              <select
                id="school_requesting"
                className={inputBase}
                value={form.school_requesting}
                onChange={(e) => setForm((f) => ({ ...f, school_requesting: e.target.value }))}
              >
                <option value="">Select a school</option>
                {schoolOptions.map((opt) => (
                  <option key={opt} value={opt}>{opt}</option>
                ))}
              </select>
              {errors.school_requesting && (<p className="text-sm text-rose-600">{errors.school_requesting}</p>)}
            </div>

            {/* Parent/Carer contact details */}
            <div className="sm:col-span-2 grid grid-cols-1 gap-6 sm:grid-cols-2">
              <div className={fieldWrap}>
                <label className={labelBase} htmlFor="parent_name">Parent/Carer name (optional)</label>
                <input id="parent_name" type="text" className={inputBase} placeholder="e.g., Alex Morgan" value={form.parent_name} onChange={(e) => setForm((f) => ({ ...f, parent_name: e.target.value }))} />
              </div>
              <div className={fieldWrap}>
                <label className={labelBase} htmlFor="parent_phone">Parent/Carer phone (optional)</label>
                <input id="parent_phone" type="tel" inputMode="tel" className={inputBase} placeholder="e.g., 07700 900123" value={form.parent_phone} onChange={(e) => setForm((f) => ({ ...f, parent_phone: e.target.value }))} />
                {errors.parent_phone && (<p className="text-sm text-rose-600">{errors.parent_phone}</p>)}
              </div>
              <div className="sm:col-span-2">
                <label className={labelBase} htmlFor="parent_email">Parent/Carer email (optional)</label>
                <input id="parent_email" type="email" inputMode="email" className={inputBase} placeholder="name@example.com" value={form.parent_email} onChange={(e) => setForm((f) => ({ ...f, parent_email: e.target.value }))} />
                {errors.parent_email && (<p className="text-sm text-rose-600">{errors.parent_email}</p>)}
              </div>
            </div>

            {/* ✅ FSM Checkbox */}
            <div className="sm:col-span-2 flex items-center gap-3">
              <input
                id="fsm"
                type="checkbox"
                checked={form.fsm}
                onChange={(e) =>
                  setForm((f) => ({ ...f, fsm: e.target.checked }))
                }
                className="h-4 w-4 rounded border-slate-300 text-slate-900 focus:ring-slate-900/40"
              />
              <label htmlFor="fsm" className={labelBase + " !mb-0"}>
                Eligible for Free School Meals (FSM)
              </label>
            </div>

            {/* ✅ Reasonable Adjustments */}
            <div className="sm:col-span-2">
              <label className={labelBase} htmlFor="reasonable_adjustments">
                Reasonable adjustments (optional)
              </label>
              <textarea
                id="reasonable_adjustments"
                rows={3}
                className={inputBase + " resize-y"}
                placeholder="e.g., additional learning support, quiet space, 1:1 assistance"
                value={form.reasonable_adjustments}
                onChange={(e) =>
                  setForm((f) => ({
                    ...f,
                    reasonable_adjustments: e.target.value,
                  }))
                }
              />
            </div>

            <div className="sm:col-span-2">
              <label className={labelBase} htmlFor="notes">Notes (optional)</label>
              <textarea id="notes" rows={5} className={inputBase + " resize-y"} placeholder="Context, safeguarding info, support needs, proposed duration, etc." value={form.notes} onChange={(e) => setForm((f) => ({ ...f, notes: e.target.value }))} />
            </div>
          </div>

          <div className="mt-8 flex items-center justify-between gap-4">
            <div className="text-xs text-slate-500">By submitting, you confirm you have appropriate consent and authority to share this information.</div>
            <button type="submit" disabled={isSubmitting} className="inline-flex items-center gap-2 rounded-2xl border border-slate-900/10 bg-slate-900 px-5 py-3 text-sm font-semibold text-white shadow-md shadow-slate-900/10 transition active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-60">
              {isSubmitting ? (<><SpinnerIcon className="h-4 w-4 animate-spin" />Submitting…</>) : (<><ArrowIcon className="h-4 w-4" />Submit request</>)}
            </button>
          </div>
        </form>

        <footer className="pt-4 text-center text-xs text-slate-500">Designed for clarity and calm—like something Apple might ship.</footer>
      </main>
    </div>
  );
}

// Map arbitrary school metadata to one of the two allowed options
function canonicalSchoolName(name) {
  const t = (name || "").toLowerCase();
  if (!t) return "";
  if (t.includes("brune")) return "KGA Brune Park";
  if (t.includes("bay") && t.includes("house")) return "KGA Bay House";
  return "";
}

// --- Icons ---
function SparkleIcon(props) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" {...props}>
      <path d="M12 2l1.9 4.6L18 8l-4.1 1.4L12 14l-1.9-4.6L6 8l4.1-1.4L12 2z" />
      <path d="M20 12l.8 1.9L23 15l-2.2.8L20 18l-.8-2.2L17 15l2.2-.8L20 12z" />
      <path d="M5 15l.6 1.4L7 17l-1.4.6L5 19l-.6-1.4L3 17l1.4-.6L5 15z" />
    </svg>
  );
}
function ArrowIcon(props) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" {...props}>
      <path d="M5 12h14" />
      <path d="M13 5l7 7-7 7" />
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
function CheckIcon(props) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" {...props}>
      <path d="M20 6L9 17l-5-5" />
    </svg>
  );
}
function ErrorIcon(props) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" {...props}>
      <path d="M12 9v4" />
      <path d="M12 17h.01" />
      <path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z" />
    </svg>
  );
}
function TimeIcon(props) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" {...props}>
      <circle cx="12" cy="12" r="9" />
      <path d="M12 7v5l3 2" />
    </svg>
  );
}
