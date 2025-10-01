import React, { useEffect, useMemo, useState } from "react";
import { supabase } from "../lib/supabase";

/**
 * ReviewTransfers.jsx — v2
 * ------------------------------------------------------------
 * Adds:
 *  - status badge + colour (pending/accepted/rejected)
 *  - Accept (sets status=accepted) and Reject (status=rejected)
 *  - Filters: year group, date range, search
 *  - Submitted-after-4pm badge using created_at
 */

export default function ReviewTransfers() {
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const [statusFilter, setStatusFilter] = useState("pending"); // "all" | "pending" | "accepted" | "rejected"
  const [yearFilter, setYearFilter] = useState(""); // "" for all, or 1..13
  const [startDate, setStartDate] = useState(""); // YYYY-MM-DD
  const [endDate, setEndDate] = useState("");   // YYYY-MM-DD
  const [query, setQuery] = useState("");

  const [drawerOpen, setDrawerOpen] = useState(false);
  const [active, setActive] = useState(null); // selected transfer

  const [respondingSchool, setRespondingSchool] = useState("");
  const [responseNotes, setResponseNotes] = useState("");
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState(null);
  const [pendingCount, setPendingCount] = useState(0);

  // Prefill responding school from the signed-in user's metadata, if present
  useEffect(() => {
    supabase.auth.getUser().then(({ data }) => {
      const s = data.user && data.user.user_metadata && data.user.user_metadata.school_name;
      if (s) setRespondingSchool(String(s));
    });
  }, []);

  async function fetchRows() {
    setLoading(true);
    setError(null);
    try {
      let q = supabase
        .from("school_to_school_transfer")
        .select("id, created_at, student_name, student_yg, date_of_transfer, school_requesting, notes, date_time_accepted, accepting_school, response_notes, status, parent_name, parent_phone, parent_email")
        .order("created_at", { ascending: false });

      if (statusFilter !== "all") q = q.eq("status", statusFilter);
      if (yearFilter) q = q.eq("student_yg", Number(yearFilter));
      if (startDate) q = q.gte("date_of_transfer", startDate);
      if (endDate) q = q.lte("date_of_transfer", endDate);

      const { data, error } = await q;
      if (error) throw error;
      setRows(Array.isArray(data) ? data : []);

      // Always fetch count of pending to show in status pill
      const { count } = await supabase
        .from("school_to_school_transfer")
        .select("*", { count: "exact", head: true })
        .eq("status", "pending");
      setPendingCount(count || 0);
    } catch (err) {
      setError(err && err.message ? err.message : "Failed to load transfers.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    fetchRows();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [statusFilter, yearFilter, startDate, endDate]);

  // Derived search filter (client‑side)
  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return rows;
    return rows.filter((r) => (
      (r.student_name && r.student_name.toLowerCase().includes(q)) ||
      (r.school_requesting && r.school_requesting.toLowerCase().includes(q))
    ));
  }, [rows, query]);

  // Group for "Tomorrow" vs previous days, used for Pending and Accepted tabs
  const tomorrowStr = useMemo(() => {
    const d = new Date();
    d.setDate(d.getDate() + 1);
    return d.toISOString().slice(0, 10);
  }, []);
  const tomorrowGroup = useMemo(
    () => filtered.filter((r) => r.date_of_transfer === tomorrowStr),
    [filtered, tomorrowStr]
  );
  const previousGroup = useMemo(
    () => filtered.filter((r) => r.date_of_transfer !== tomorrowStr),
    [filtered, tomorrowStr]
  );
  const [showPrevious, setShowPrevious] = useState(false);

  function openDrawer(row) {
    setActive(row);
    setResponseNotes(row.response_notes || "");
    setRespondingSchool((prev) => prev || row.accepting_school || "");
    setSaveError(null);
    setDrawerOpen(true);
  }

  function closeDrawer() {
    setDrawerOpen(false);
    setActive(null);
    setSaveError(null);
  }

  async function handleAccept() {
    await updateStatus("accepted");
  }

  async function handleReject() {
    await updateStatus("rejected");
  }

  async function updateStatus(targetStatus) {
    setSaveError(null);
    if (!active) return;

    const school = (respondingSchool || "").trim();
    if (!school) {
      setSaveError("Please enter your school name.");
      return;
    }

    setSaving(true);
    try {
      const update = {
        accepting_school: school,
        response_notes: (responseNotes || "").trim() || null,
        status: targetStatus,
      };
      if (targetStatus === "accepted") {
        update.date_time_accepted = new Date().toISOString();
      } else {
        update.date_time_accepted = null;
      }

      const { error } = await supabase
        .from("school_to_school_transfer")
        .update(update)
        .eq("id", active.id);

      if (error) throw error;

      setRows((prev) => prev.map((r) => (r.id === active.id ? { ...r, ...update } : r)));

      closeDrawer();

      // If we filter by a specific status and item no longer matches, refetch
      if (statusFilter !== "all" && statusFilter !== targetStatus) {
        fetchRows();
      }
    } catch (err) {
      setSaveError(err && err.message ? err.message : "Could not update.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="min-h-[100svh] w-full bg-gradient-to-b from-slate-50 to-slate-100 text-slate-900 antialiased">
      <div className="pointer-events-none fixed inset-x-0 top-0 h-24 bg-gradient-to-b from-white/80 to-transparent" />

      <main className="mx-auto max-w-6xl px-6 py-10 sm:py-16">
        <header className="mb-6 space-y-2 sm:mb-8">
          <div className="inline-flex items-center gap-3 rounded-full border border-slate-200 bg-white/70 px-3 py-1.5 shadow-sm backdrop-blur">
            <InboxIcon className="h-4 w-4" />
            <span className="text-[13px] font-semibold tracking-tight text-slate-700">Review Transfer Requests</span>
          </div>
          <h1 className="text-3xl font-semibold tracking-tight sm:text-4xl">Inbox</h1>
          <p className="max-w-prose text-slate-600">Browse requests and accept or reject those you can accommodate.</p>
        </header>

        {/* Controls */}
        <div className="mb-4 grid grid-cols-1 gap-3 sm:mb-6 sm:grid-cols-12 sm:items-end">
          {/* Status */}
          <div className="sm:col-span-4">
            <label className="mb-2 block text-sm font-medium text-slate-700">Status</label>
            <div className="inline-flex w-full items-center gap-1 rounded-2xl border border-slate-200 bg-white/70 p-1 shadow-sm backdrop-blur">
              {[
                { key: "all", label: "All" },
                { key: "pending", label: `Pending${pendingCount > 0 ? ` (${pendingCount})` : ""}` },
                { key: "accepted", label: "Accepted" },
                { key: "rejected", label: "Rejected" },
              ].map((opt) => (
                <button
                  key={opt.key}
                  onClick={() => setStatusFilter(opt.key)}
                  className={`flex-1 rounded-xl px-3 py-1.5 text-sm font-medium transition ${
                    statusFilter === opt.key ? "bg-slate-900 text-white shadow" : "text-slate-700 hover:bg-slate-100"
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          {/* Year group */}
          <div className="sm:col-span-2">
            <label className="mb-2 block text-sm font-medium text-slate-700">Year group</label>
            <select
              value={yearFilter}
              onChange={(e) => setYearFilter(e.target.value)}
              className="w-full rounded-2xl border border-slate-300/70 bg-white/70 px-3 py-2.5 text-sm shadow-sm outline-none focus:border-slate-900/40 focus:ring-4 focus:ring-slate-900/10"
            >
              <option value="">All</option>
              {Array.from({ length: 13 }, (_, i) => i + 1).map((n) => (
                <option key={n} value={n}>Y{n}</option>
              ))}
            </select>
          </div>

          {/* Date range */}
          <div className="sm:col-span-3">
            <label className="mb-2 block text-sm font-medium text-slate-700">Date from</label>
            <input type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} className="w-full rounded-2xl border border-slate-300/70 bg-white/70 px-3 py-2.5 text-sm shadow-sm outline-none focus:border-slate-900/40 focus:ring-4 focus:ring-slate-900/10" />
          </div>
          <div className="sm:col-span-3">
            <label className="mb-2 block text-sm font-medium text-slate-700">Date to</label>
            <input type="date" value={endDate} onChange={(e) => setEndDate(e.target.value)} className="w-full rounded-2xl border border-slate-300/70 bg-white/70 px-3 py-2.5 text-sm shadow-sm outline-none focus:border-slate-900/40 focus:ring-4 focus:ring-slate-900/10" />
          </div>

          {/* Search */}
          <div className="sm:col-span-12">
            <div className="relative w-full">
              <SearchIcon className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                className="w-full rounded-2xl border border-slate-300/70 bg-white/70 py-2.5 pl-9 pr-3 text-sm outline-none shadow-sm placeholder-slate-400 focus:border-slate-900/40 focus:ring-4 focus:ring-slate-900/10"
                placeholder="Search by student or requesting school…"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
              />
            </div>
          </div>
        </div>

        {/* Error */}
        {error && (
          <div className="mb-4 rounded-3xl border border-rose-200 bg-rose-50/80 p-4 text-rose-800 shadow-sm">
            <div className="flex items-start gap-3"><ErrorIcon className="mt-0.5 h-5 w-5" /><div>
              <p className="font-medium">Couldn’t load</p>
              <p className="text-sm opacity-90">{error}</p>
            </div></div>
          </div>
        )}

        {/* List */}
        <div className="grid grid-cols-1 gap-4 sm:gap-6">
          {loading ? (
            <SkeletonCard />
          ) : filtered.length === 0 ? (
            <EmptyState onRefresh={fetchRows} />
          ) : (
            // For Pending and Accepted, show Tomorrow first, then collapsible previous
            (statusFilter === "pending" || statusFilter === "accepted") ? (
              <>
                {tomorrowGroup.length > 0 && (
                  <div className="space-y-4">
                    <h2 className="text-lg font-semibold text-slate-700">Tomorrow’s Transfers</h2>
                    {tomorrowGroup.map((r) => (
                      <article key={r.id} className={`rounded-3xl border p-4 shadow-sm shadow-slate-900/5 backdrop-blur-xl sm:p-6 ${statusCardClass(r.status)}`}>
                        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                          <div className="space-y-1">
                            <div className="flex items-center gap-2">
                              <h3 className="text-lg font-semibold tracking-tight">{r.student_name} <span className="text-slate-400">• Y{r.student_yg}</span></h3>
                              <StatusBadge status={r.status} />
                              {submittedAfter4pm(r.created_at) && (
                                <span className="rounded-full border border-amber-200 bg-amber-50 px-2 py-0.5 text-[11px] font-medium text-amber-800">after 16:00</span>
                              )}
                            </div>
                            <p className="text-sm text-slate-600">Requesting: <span className="font-medium text-slate-800">{r.school_requesting}</span> · Transfer date: {formatDate(r.date_of_transfer)}</p>
                            {r.notes && (<p className="text-sm text-slate-600 line-clamp-2">{r.notes}</p>)}
                            {r.parent_name || r.parent_phone || r.parent_email ? (
                              <p className="text-xs text-slate-500">Parent: {r.parent_name || "—"} {r.parent_phone ? `• ${r.parent_phone}` : ""} {r.parent_email ? `• ${r.parent_email}` : ""}</p>
                            ) : null}
                            {r.date_time_accepted && r.status === "accepted" && (
                              <p className="text-xs text-emerald-700">Accepted by {r.accepting_school} on {formatDateTime(r.date_time_accepted)}</p>
                            )}
                          </div>

                          <div className="flex items-center gap-2">
                            <button onClick={() => openDrawer(r)} className="inline-flex items-center gap-2 rounded-2xl border border-slate-900/10 bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white shadow-md shadow-slate-900/10 transition active:scale-[0.99]">
                              <EyeIcon className="h-4 w-4" /> View
                            </button>
                          </div>
                        </div>
                      </article>
                    ))}
                  </div>
                )}

                {previousGroup.length > 0 && (
                  <div className="mt-6">
                    <button
                      onClick={() => setShowPrevious(!showPrevious)}
                      className="text-sm font-medium text-slate-600 hover:text-slate-900"
                    >
                      {showPrevious ? "Hide previous days" : `Show previous days (${previousGroup.length})`}
                    </button>
                    {showPrevious && (
                      <div className="mt-3 space-y-4">
                        {previousGroup.map((r) => (
                          <article key={r.id} className={`rounded-3xl border p-4 shadow-sm shadow-slate-900/5 backdrop-blur-xl sm:p-6 ${statusCardClass(r.status)}`}>
                            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                              <div className="space-y-1">
                                <div className="flex items-center gap-2">
                                  <h3 className="text-lg font-semibold tracking-tight">{r.student_name} <span className="text-slate-400">• Y{r.student_yg}</span></h3>
                                  <StatusBadge status={r.status} />
                                  {submittedAfter4pm(r.created_at) && (
                                    <span className="rounded-full border border-amber-200 bg-amber-50 px-2 py-0.5 text-[11px] font-medium text-amber-800">after 16:00</span>
                                  )}
                                </div>
                                <p className="text-sm text-slate-600">Requesting: <span className="font-medium text-slate-800">{r.school_requesting}</span> · Transfer date: {formatDate(r.date_of_transfer)}</p>
                                {r.notes && (<p className="text-sm text-slate-600 line-clamp-2">{r.notes}</p>)}
                                {r.parent_name || r.parent_phone || r.parent_email ? (
                                  <p className="text-xs text-slate-500">Parent: {r.parent_name || "—"} {r.parent_phone ? `• ${r.parent_phone}` : ""} {r.parent_email ? `• ${r.parent_email}` : ""}</p>
                                ) : null}
                                {r.date_time_accepted && r.status === "accepted" && (
                                  <p className="text-xs text-emerald-700">Accepted by {r.accepting_school} on {formatDateTime(r.date_time_accepted)}</p>
                                )}
                              </div>

                              <div className="flex items-center gap-2">
                                <button onClick={() => openDrawer(r)} className="inline-flex items-center gap-2 rounded-2xl border border-slate-900/10 bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white shadow-md shadow-slate-900/10 transition active:scale-[0.99]">
                                  <EyeIcon className="h-4 w-4" /> View
                                </button>
                              </div>
                            </div>
                          </article>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </>
            ) : (
              // Default rendering for All/Rejected
              filtered.map((r) => (
                <article key={r.id} className={`rounded-3xl border p-4 shadow-sm shadow-slate-900/5 backdrop-blur-xl sm:p-6 ${statusCardClass(r.status)}`}>
                  <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                    <div className="space-y-1">
                      <div className="flex items-center gap-2">
                        <h3 className="text-lg font-semibold tracking-tight">{r.student_name} <span className="text-slate-400">• Y{r.student_yg}</span></h3>
                        <StatusBadge status={r.status} />
                        {submittedAfter4pm(r.created_at) && (
                          <span className="rounded-full border border-amber-200 bg-amber-50 px-2 py-0.5 text-[11px] font-medium text-amber-800">after 16:00</span>
                        )}
                      </div>
                      <p className="text-sm text-slate-600">Requesting: <span className="font-medium text-slate-800">{r.school_requesting}</span> · Transfer date: {formatDate(r.date_of_transfer)}</p>
                      {r.notes && (<p className="text-sm text-slate-600 line-clamp-2">{r.notes}</p>)}
                      {r.parent_name || r.parent_phone || r.parent_email ? (
                        <p className="text-xs text-slate-500">Parent: {r.parent_name || "—"} {r.parent_phone ? `• ${r.parent_phone}` : ""} {r.parent_email ? `• ${r.parent_email}` : ""}</p>
                      ) : null}
                      {r.date_time_accepted && r.status === "accepted" && (
                        <p className="text-xs text-emerald-700">Accepted by {r.accepting_school} on {formatDateTime(r.date_time_accepted)}</p>
                      )}
                    </div>

                    <div className="flex items-center gap-2">
                      <button onClick={() => openDrawer(r)} className="inline-flex items-center gap-2 rounded-2xl border border-slate-900/10 bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white shadow-md shadow-slate-900/10 transition active:scale-[0.99]">
                        <EyeIcon className="h-4 w-4" /> View
                      </button>
                    </div>
                  </div>
                </article>
              ))
            )
          )}
        </div>
      </main>

      {/* Drawer */}
      {drawerOpen && active && (
        <div className="fixed inset-0 z-50">
          <div className="absolute inset-0 bg-slate-900/30" onClick={closeDrawer} />
          <aside className="absolute right-0 top-0 h-full w-full max-w-xl overflow-auto border-l border-slate-200 bg-white p-6 shadow-xl">
            <div className="mb-4 flex items-center justify-between">
              <h2 className="text-xl font-semibold tracking-tight">Transfer details</h2>
              <button onClick={closeDrawer} className="rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-sm shadow-sm">Close</button>
            </div>

            <section className="space-y-1">
              <p className="text-sm text-slate-500">Reference ID</p>
              <p className="font-mono text-sm">{active.id}</p>
            </section>

            <section className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
              <Field label="Student name" value={active.student_name} />
              <Field label="Year group" value={`Y${active.student_yg}`} />
              <Field label="Transfer date" value={formatDate(active.date_of_transfer)} />
              <Field label="Requesting school" value={active.school_requesting} />
            </section>

            {active.notes && (
              <section className="mt-4">
                <p className="text-sm text-slate-500">Notes</p>
                <p className="mt-1 whitespace-pre-wrap text-[15px] leading-relaxed text-slate-800">{active.notes}</p>
              </section>
            )}

            {(active.parent_name || active.parent_phone || active.parent_email) && (
              <section className="mt-4">
                <p className="text-sm text-slate-500">Parent/Carer</p>
                <p className="mt-1 text-[15px] text-slate-800">{active.parent_name || "—"}{active.parent_phone ? ` • ${active.parent_phone}` : ""}{active.parent_email ? ` • ${active.parent_email}` : ""}</p>
              </section>
            )}

            <hr className="my-6 border-slate-200" />

            {active.status === "accepted" ? (
              <div className="rounded-2xl border border-emerald-200 bg-emerald-50/80 p-4 text-emerald-800">
                <p className="font-medium">Already accepted</p>
                <p className="text-sm opacity-90">By {active.accepting_school} on {formatDateTime(active.date_time_accepted)}</p>
                {active.response_notes && (<p className="mt-2 text-sm">Response notes: {active.response_notes}</p>)}
              </div>
            ) : active.status === "rejected" ? (
              <div className="rounded-2xl border border-rose-200 bg-rose-50/80 p-4 text-rose-800">
                <p className="font-medium">Already rejected</p>
                {active.accepting_school && (<p className="text-sm opacity-90">By {active.accepting_school}</p>)}
                {active.response_notes && (<p className="mt-2 text-sm">Response notes: {active.response_notes}</p>)}
              </div>
            ) : (
              <div className="space-y-4">
                <div>
                  <label className="mb-2 block text-sm font-medium text-slate-700">Your school</label>
                  <input value={respondingSchool} onChange={(e) => setRespondingSchool(e.target.value)} placeholder="e.g., King’s Academy Brune Park" className="block w-full rounded-2xl border border-slate-300/70 bg-white/70 px-4 py-2.5 text-slate-900 placeholder-slate-400 shadow-sm outline-none backdrop-blur transition focus:border-slate-900/40 focus:ring-4 focus:ring-slate-900/10" />
                </div>

                <div>
                  <label className="mb-2 block text-sm font-medium text-slate-700">Response notes (optional)</label>
                  <textarea value={responseNotes} onChange={(e) => setResponseNotes(e.target.value)} rows={5} placeholder="Capacity, safeguarding arrangements, contact person…" className="block w-full resize-y rounded-2xl border border-slate-300/70 bg-white/70 px-4 py-2.5 text-slate-900 placeholder-slate-400 shadow-sm outline-none backdrop-blur transition focus:border-slate-900/40 focus:ring-4 focus:ring-slate-900/10" />
                </div>

                {saveError && (<div className="rounded-2xl border border-rose-200 bg-rose-50/80 p-3 text-rose-800"><p className="text-sm">{saveError}</p></div>)}

                <div className="flex flex-wrap items-center justify-end gap-3">
                  <button onClick={handleReject} disabled={saving} className="inline-flex items-center gap-2 rounded-2xl border border-rose-200 bg-rose-600/90 px-5 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-rose-600 disabled:opacity-60"><XIcon className="h-4 w-4" /> Reject</button>
                  <button onClick={handleAccept} disabled={saving} className="inline-flex items-center gap-2 rounded-2xl border border-emerald-200 bg-emerald-600/90 px-5 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-emerald-600 disabled:opacity-60">{saving ? <SpinnerIcon className="h-4 w-4 animate-spin" /> : <CheckIcon className="h-4 w-4" />} {saving ? "Saving…" : "Accept"}</button>
                </div>
              </div>
            )}
          </aside>
        </div>
      )}
    </div>
  );
}

// --- UI bits ---
function Field({ label, value }) {
  return (
    <div>
      <p className="text-sm text-slate-500">{label}</p>
      <p className="mt-1 text-[15px] font-medium text-slate-800">{value}</p>
    </div>
  );
}

function SkeletonCard() {
  return (
    <div className="animate-pulse rounded-3xl border border-slate-200/80 bg-white/70 p-6 shadow-sm shadow-slate-900/5">
      <div className="h-5 w-56 rounded bg-slate-200" />
      <div className="mt-3 h-4 w-72 rounded bg-slate-200" />
      <div className="mt-2 h-4 w-64 rounded bg-slate-200" />
    </div>
  );
}

function EmptyState({ onRefresh }) {
  return (
    <div className="rounded-3xl border border-slate-200/80 bg-white/70 p-10 text-center shadow-sm shadow-slate-900/5">
      <InboxIcon className="mx-auto h-6 w-6 text-slate-400" />
      <p className="mt-2 text-sm text-slate-600">No transfer requests match your filters.</p>
      <div className="mt-4">
        <button onClick={onRefresh} className="rounded-2xl border border-slate-200 bg-white px-4 py-2 text-sm shadow-sm">Refresh</button>
      </div>
    </div>
  );
}

// --- Helpers ---
function formatDate(yyyyMmDd) {
  try {
    const d = new Date(yyyyMmDd + "T00:00:00Z");
    return d.toLocaleDateString(undefined, { year: "numeric", month: "short", day: "numeric" });
  } catch {
    return yyyyMmDd;
  }
}

function formatDateTime(iso) {
  try {
    const d = new Date(iso);
    return d.toLocaleString(undefined, { year: "numeric", month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" });
  } catch {
    return iso;
  }
}

function submittedAfter4pm(created_at_iso) {
  try {
    const d = new Date(created_at_iso);
    return d.getHours() >= 16;
  } catch {
    return false;
  }
}

function statusCardClass(status) {
  switch ((status || "").toLowerCase()) {
    case "accepted":
      return "border-emerald-200 bg-emerald-50/70";
    case "rejected":
      return "border-rose-200 bg-rose-50/70";
    default:
      return "border-slate-200/80 bg-white/70"; // pending/unknown
  }
}

function StatusBadge({ status }) {
  const s = (status || "pending").toLowerCase();
  const map = {
    pending: { cls: "border-slate-300 bg-slate-50 text-slate-700", label: "Pending" },
    accepted: { cls: "border-emerald-200 bg-emerald-50 text-emerald-800", label: "Accepted" },
    rejected: { cls: "border-rose-200 bg-rose-50 text-rose-800", label: "Rejected" },
  };
  const { cls, label } = map[s] || map.pending;
  return <span className={`rounded-full border px-2 py-0.5 text-[11px] font-medium ${cls}`}>{label}</span>;
}

// --- Icons ---
function InboxIcon(props) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" {...props}>
      <path d="M3 12l3-7h12l3 7v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-7z" />
      <path d="M3 12h6l2 3h2l2-3h6" />
    </svg>
  );
}
function SearchIcon(props) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" {...props}>
      <circle cx="11" cy="11" r="7" />
      <path d="M20 20l-3.5-3.5" />
    </svg>
  );
}
function EyeIcon(props) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" {...props}>
      <path d="M1 12s4-7 11-7 11 7 11 7-4 7-11 7S1 12 1 12z" />
      <circle cx="12" cy="12" r="3" />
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
function XIcon(props) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" {...props}>
      <path d="M18 6L6 18" />
      <path d="M6 6l12 12" />
    </svg>
  );
}
