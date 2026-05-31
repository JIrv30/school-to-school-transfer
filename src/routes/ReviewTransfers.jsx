import React, { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { supabase } from "../lib/supabase";
import {
  buildAttendedUpdate,
  buildStatusUpdate,
  buildSuccessfulUpdate,
  deriveWorkflowStage,
} from "../lib/workflow";

const RESPONDING_SCHOOL_OPTIONS = ["KGA Brune Park", "KGA Bay House"];

/** 
 * ReviewTransfers.jsx — v2
 * ------------------------------------------------------------
 * Adds:
 *  - status badge + colour (pending/accepted/rejected)
 *  - Accept/reject decisions plus workflow stage syncing for webhooks
 *  - Filters: year group, date range, search
 *  - Submitted-after-4pm badge using created_at
 */

export default function ReviewTransfers({ mode = "operations" }) {
  const isAnalysisMode = mode === "analysis";
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const [statusFilter, setStatusFilter] = useState("all"); // "all" | "pending" | "accepted" | "rejected"
  const [yearFilter, setYearFilter] = useState(""); // "" for all, or 1..13
  const [schoolFilter, setSchoolFilter] = useState(""); // "" for all, or specific school_requesting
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
  const [editing, setEditing] = useState(false);
  const [editValues, setEditValues] = useState(createEmptyEditValues);
  const [editSaving, setEditSaving] = useState(false);
  const [editError, setEditError] = useState(null);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState(null);
  const [attendedSaving, setAttendedSaving] = useState(false);
  const [attendedError, setAttendedError] = useState(null);
  const [successfulSaving, setSuccessfulSaving] = useState(false);
  const [successfulError, setSuccessfulError] = useState(null);
  const [successComment, setSuccessComment] = useState("");
  const [successCommentSaving, setSuccessCommentSaving] = useState(false);

  const yesterdayStr = useMemo(() => getLocalDateKey(-1), []);
  const todayStr = useMemo(() => getLocalDateKey(0), []);
  const tomorrowStr = useMemo(() => getLocalDateKey(1), []);

  // Prefill responding school from the signed-in user's metadata, if present
  useEffect(() => {
    supabase.auth.getUser().then(({ data }) => {
      const s = data.user && data.user.user_metadata && data.user.user_metadata.school_name;
      const canonical = canonicalRespondingSchool(s);
      if (canonical) setRespondingSchool(canonical);
    });
  }, []);

  async function fetchRows() {
    setLoading(true);
    setError(null);
    try {
      let q = supabase
        .from("school_to_school_transfer")
        .select("id, created_at, student_name, student_yg, date_of_transfer, school_requesting, notes, date_time_accepted, date_time_attended, date_time_successful, accepting_school, response_notes, status, workflow_stage, parent_name, parent_phone, parent_email, attended, successful, success_comment")
        .order("created_at", { ascending: false });

      if (statusFilter !== "all") q = q.eq("status", statusFilter);
      if (yearFilter) q = q.eq("student_yg", Number(yearFilter));
      if (schoolFilter) q = q.eq("school_requesting", schoolFilter);
      if (isAnalysisMode) {
        if (startDate) q = q.gte("date_of_transfer", startDate);
        if (endDate) q = q.lte("date_of_transfer", endDate);
      } else {
        q = q.gte("date_of_transfer", yesterdayStr).lte("date_of_transfer", tomorrowStr);
      }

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
  }, [statusFilter, yearFilter, schoolFilter, startDate, endDate, isAnalysisMode, yesterdayStr, tomorrowStr]);

  // Derived search filter (client‑side)
  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return rows;
    return rows.filter((r) => (
      (r.student_name && r.student_name.toLowerCase().includes(q)) ||
      (r.school_requesting && r.school_requesting.toLowerCase().includes(q))
    ));
  }, [rows, query]);

  // Group by transfer day for operational review
  const todayGroup = useMemo(
    () => filtered.filter((r) => r.date_of_transfer === todayStr),
    [filtered, todayStr]
  );
  const yesterdayGroup = useMemo(
    () => filtered.filter((r) => r.date_of_transfer === yesterdayStr),
    [filtered, yesterdayStr]
  );
  const tomorrowGroup = useMemo(
    () => filtered.filter((r) => r.date_of_transfer === tomorrowStr),
    [filtered, tomorrowStr]
  );
  const boardSections = useMemo(
    () => [
      { id: "today", label: "Today", tone: "emerald", date: todayStr, rows: todayGroup },
      { id: "tomorrow", label: "Tomorrow", tone: "amber", date: tomorrowStr, rows: tomorrowGroup },
      { id: "yesterday", label: "Yesterday", tone: "slate", date: yesterdayStr, rows: yesterdayGroup },
    ],
    [todayStr, tomorrowStr, yesterdayStr, todayGroup, tomorrowGroup, yesterdayGroup]
  );

  function openDrawer(row) {
    setActive(row);
    setResponseNotes(row.response_notes || "");
    setSuccessComment(row.success_comment || "");
    const canonical = canonicalRespondingSchool(row.accepting_school);
    setRespondingSchool((prev) => prev || canonical || "");
    setSaveError(null);
    setEditing(false);
    setEditValues(mapRowToEditValues(row));
    setEditSaving(false);
    setEditError(null);
    setDeleting(false);
    setDeleteError(null);
    setAttendedSaving(false);
    setAttendedError(null);
    setSuccessfulSaving(false);
    setSuccessfulError(null);
    setSuccessCommentSaving(false);
    setDrawerOpen(true);
  }

  function closeDrawer() {
    setDrawerOpen(false);
    setActive(null);
    setSaveError(null);
    setEditing(false);
    setEditValues(createEmptyEditValues());
    setEditSaving(false);
    setEditError(null);
    setDeleting(false);
    setDeleteError(null);
    setAttendedSaving(false);
    setAttendedError(null);
    setSuccessfulSaving(false);
    setSuccessfulError(null);
    setSuccessCommentSaving(false);
    setSuccessComment("");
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
      setSaveError("Please select your school.");
      return;
    }

    setSaving(true);
    try {
      const update = {
        accepting_school: school,
        response_notes: (responseNotes || "").trim() || null,
        ...buildStatusUpdate(targetStatus),
      };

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
  async function handleEditSave() {
    if (!active) return;

    const trimmedName = (editValues.student_name || "").trim();
    const trimmedSchool = (editValues.school_requesting || "").trim();
    if (!trimmedName) {
      setEditError("Student name is required.");
      return;
    }
    if (!editValues.student_yg) {
      setEditError("Year group is required.");
      return;
    }
    if (!editValues.date_of_transfer) {
      setEditError("Transfer date is required.");
      return;
    }
    if (!trimmedSchool) {
      setEditError("Requesting school is required.");
      return;
    }

    const payload = {
      student_name: trimmedName,
      student_yg: Number(editValues.student_yg),
      date_of_transfer: editValues.date_of_transfer,
      school_requesting: trimmedSchool,
      notes: (editValues.notes || "").trim() || null,
      parent_name: (editValues.parent_name || "").trim() || null,
      parent_phone: (editValues.parent_phone || "").trim() || null,
      parent_email: (editValues.parent_email || "").trim() || null,
    };

    setEditError(null);
    setEditSaving(true);
    try {
      const { error } = await supabase
        .from("school_to_school_transfer")
        .update(payload)
        .eq("id", active.id);

      if (error) throw error;

      const updatedRow = { ...active, ...payload };
      setRows((prev) => prev.map((r) => (r.id === active.id ? { ...r, ...payload } : r)));
      setActive(updatedRow);
      setEditValues(mapRowToEditValues(updatedRow));
      setEditing(false);
    } catch (err) {
      setEditError(err && err.message ? err.message : "Could not save changes.");
    } finally {
      setEditSaving(false);
    }
  }

  async function handleDelete() {
    if (!active) return;
    if (typeof window !== "undefined" && !window.confirm("Delete this transfer request? This cannot be undone.")) {
      return;
    }

    setDeleteError(null);
    setDeleting(true);
    try {
      const { error } = await supabase
        .from("school_to_school_transfer")
        .delete()
        .eq("id", active.id);

      if (error) throw error;

      setRows((prev) => prev.filter((r) => r.id !== active.id));
      if (active.status === "pending") {
        setPendingCount((prev) => Math.max(0, prev - 1));
      }
      closeDrawer();
    } catch (err) {
      setDeleteError(err && err.message ? err.message : "Could not delete transfer.");
    } finally {
      setDeleting(false);
    }
  }

  async function handleAttendedToggle(nextValue) {
    if (!active) return;
    setAttendedError(null);
    setAttendedSaving(true);
    const currentId = active.id;
    const optimisticUpdate = buildAttendedUpdate(active, nextValue);
    const previousValue = active.attended;
    const previousStage = active.workflow_stage;
    const previousAttendedAt = active.date_time_attended;
    setActive((prev) => (prev ? { ...prev, ...optimisticUpdate } : prev));
    setRows((prev) => prev.map((r) => (r.id === currentId ? { ...r, ...optimisticUpdate } : r)));
    try {
      const { error } = await supabase
        .from("school_to_school_transfer")
        .update(optimisticUpdate)
        .eq("id", currentId);

      if (error) throw error;
    } catch (err) {
      setActive((prev) => (prev ? { ...prev, attended: previousValue ?? null, workflow_stage: previousStage ?? null, date_time_attended: previousAttendedAt ?? null } : prev));
      setRows((prev) => prev.map((r) => (r.id === currentId ? { ...r, attended: previousValue ?? null, workflow_stage: previousStage ?? null, date_time_attended: previousAttendedAt ?? null } : r)));
      setAttendedError(err && err.message ? err.message : "Could not update attendance.");
    } finally {
      setAttendedSaving(false);
    }
  }

  async function handleSuccessfulToggle(nextValue) {
    if (!active) return;
    setSuccessfulError(null);
    setSuccessfulSaving(true);
    const currentId = active.id;
    const optimisticUpdate = buildSuccessfulUpdate(active, nextValue);
    const previousValue = active.successful;
    const previousStage = active.workflow_stage;
    const previousSuccessfulAt = active.date_time_successful;
    setActive((prev) => (prev ? { ...prev, ...optimisticUpdate } : prev));
    setRows((prev) => prev.map((r) => (r.id === currentId ? { ...r, ...optimisticUpdate } : r)));
    try {
      const { error } = await supabase
        .from("school_to_school_transfer")
        .update(optimisticUpdate)
        .eq("id", currentId);

      if (error) throw error;
    } catch (err) {
      setActive((prev) => (prev ? { ...prev, successful: previousValue ?? null, workflow_stage: previousStage ?? null, date_time_successful: previousSuccessfulAt ?? null } : prev));
      setRows((prev) => prev.map((r) => (r.id === currentId ? { ...r, successful: previousValue ?? null, workflow_stage: previousStage ?? null, date_time_successful: previousSuccessfulAt ?? null } : r)));
      setSuccessfulError(err && err.message ? err.message : "Could not update outcome.");
    } finally {
      setSuccessfulSaving(false);
    }
  }

  async function handleSuccessCommentSave() {
    if (!active) return;

    setSuccessfulError(null);
    setSuccessCommentSaving(true);
    const currentId = active.id;
    const nextComment = (successComment || "").trim();
    const previousComment = active.success_comment || "";

    setActive((prev) => (prev ? { ...prev, success_comment: nextComment || null } : prev));
    setRows((prev) =>
      prev.map((r) => (r.id === currentId ? { ...r, success_comment: nextComment || null } : r))
    );

    try {
      const { error } = await supabase
        .from("school_to_school_transfer")
        .update({ success_comment: nextComment || null })
        .eq("id", currentId);

      if (error) throw error;
    } catch (err) {
      setActive((prev) => (prev ? { ...prev, success_comment: previousComment || null } : prev));
      setRows((prev) =>
        prev.map((r) => (r.id === currentId ? { ...r, success_comment: previousComment || null } : r))
      );
      setSuccessfulError(err && err.message ? err.message : "Could not save outcome notes.");
    } finally {
      setSuccessCommentSaving(false);
    }
  }

  return (
    <div className="min-h-[100svh] w-full bg-gradient-to-b from-slate-50 to-slate-100 text-slate-900 antialiased">
      <div className="pointer-events-none fixed inset-x-0 top-0 h-24 bg-gradient-to-b from-white/80 to-transparent" />

      <main className="mx-auto max-w-6xl px-6 py-10 sm:py-16">
        <header className="mb-6 space-y-3 sm:mb-8">
          <div className="inline-flex items-center gap-3 rounded-full border border-slate-200 bg-white/70 px-3 py-1.5 shadow-sm backdrop-blur">
            {isAnalysisMode ? <ChartIcon className="h-4 w-4" /> : <InboxIcon className="h-4 w-4" />}
            <span className="text-[13px] font-semibold tracking-tight text-slate-700">
              {isAnalysisMode ? "Transfer Analysis" : "Daily Review"}
            </span>
          </div>
          <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
            <div className="space-y-2">
              <h1 className="text-3xl font-semibold tracking-tight sm:text-4xl">
                {isAnalysisMode ? "Analysis" : "Review"}
              </h1>
              <p className="max-w-2xl text-slate-600">
                {isAnalysisMode
                  ? "Use broader filters to review historic requests, search for students, and inspect transfer outcomes."
                  : "This board only shows yesterday, today, and tomorrow so staff can work the active register without the full historical volume getting in the way."}
              </p>
            </div>
            <Link
              to={isAnalysisMode ? "/transfer/review" : "/transfer/analysis"}
              className="inline-flex items-center gap-2 self-start rounded-2xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-800 shadow-sm transition hover:bg-slate-50"
            >
              {isAnalysisMode ? <InboxIcon className="h-4 w-4" /> : <ChartIcon className="h-4 w-4" />}
              {isAnalysisMode ? "Back to review" : "Open analysis"}
            </Link>
          </div>
        </header>

        <div className="mb-4 grid grid-cols-1 gap-3 sm:mb-6 sm:grid-cols-12 sm:items-end">
          <div className={isAnalysisMode ? "sm:col-span-4" : "sm:col-span-5"}>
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

          {isAnalysisMode && (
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
          )}

          {isAnalysisMode && (
            <>
              <div className="sm:col-span-3">
                <label className="mb-2 block text-sm font-medium text-slate-700">Date from</label>
                <input type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} className="w-full rounded-2xl border border-slate-300/70 bg-white/70 px-3 py-2.5 text-sm shadow-sm outline-none focus:border-slate-900/40 focus:ring-4 focus:ring-slate-900/10" />
              </div>
              <div className="sm:col-span-3">
                <label className="mb-2 block text-sm font-medium text-slate-700">Date to</label>
                <input type="date" value={endDate} onChange={(e) => setEndDate(e.target.value)} className="w-full rounded-2xl border border-slate-300/70 bg-white/70 px-3 py-2.5 text-sm shadow-sm outline-none focus:border-slate-900/40 focus:ring-4 focus:ring-slate-900/10" />
              </div>
            </>
          )}

          <div className="sm:col-span-12">
            <label className="mb-2 block text-sm font-medium text-slate-700">School</label>
            <div className="inline-flex w-full flex-wrap items-center gap-1 rounded-2xl border border-slate-200 bg-white/70 p-1 shadow-sm backdrop-blur">
              {[
                { key: "", label: "All" },
                { key: "KGA Brune Park", label: "KGA Brune Park" },
                { key: "KGA Bay House", label: "KGA Bay House" },
              ].map((opt) => (
                <button
                  key={opt.key || "all"}
                  onClick={() => setSchoolFilter(opt.key)}
                  className={`rounded-xl px-3 py-1.5 text-sm font-medium transition ${
                    schoolFilter === opt.key ? "bg-slate-900 text-white shadow" : "text-slate-700 hover:bg-slate-100"
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          {isAnalysisMode && (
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
          )}
        </div>

        {!isAnalysisMode && (
          <div className="mb-6 grid grid-cols-1 gap-4 md:grid-cols-3">
            {boardSections.map((section) => (
              <a
                key={section.id}
                href={`#${section.id}`}
                className={`rounded-3xl border p-4 shadow-sm transition hover:-translate-y-0.5 ${
                  section.tone === "emerald"
                    ? "border-emerald-200 bg-emerald-50/80"
                    : section.tone === "amber"
                      ? "border-amber-200 bg-amber-50/80"
                      : "border-slate-200 bg-white/80"
                }`}
              >
                <p className="text-sm font-semibold text-slate-900">{section.label}</p>
                <p className="mt-1 text-2xl font-semibold tracking-tight text-slate-900">{section.rows.length}</p>
                <p className="mt-1 text-sm text-slate-600">{formatDate(section.date)}</p>
              </a>
            ))}
          </div>
        )}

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
            <EmptyState
              onRefresh={fetchRows}
              message={
                isAnalysisMode
                  ? "No transfer requests match your filters."
                  : "No transfers for yesterday, today, or tomorrow match the current filters."
              }
            />
          ) : (
            isAnalysisMode ? (
              filtered.map((r) => (
                <TransferCard key={r.id} row={r} onOpen={openDrawer} />
              ))
            ) : (
              boardSections.map((section) => (
                <TransferSection
                  key={section.id}
                  id={section.id}
                  title={section.label}
                  dateLabel={formatDate(section.date)}
                  rows={section.rows}
                  tone={section.tone}
                  onOpen={openDrawer}
                />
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
            <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-xl font-semibold tracking-tight">Transfer details</h2>
              <div className="flex flex-wrap items-center gap-2">
                {editing ? (
                  <>
                    <button
                      onClick={() => {
                        setEditValues(mapRowToEditValues(active));
                        setEditError(null);
                        setEditing(false);
                      }}
                      disabled={editSaving}
                      className="rounded-2xl border border-slate-200 bg-white px-3 py-1.5 text-sm shadow-sm transition hover:bg-slate-100 disabled:opacity-60"
                    >
                      Cancel
                    </button>
                    <button
                      onClick={handleEditSave}
                      disabled={editSaving}
                      className="inline-flex items-center gap-2 rounded-2xl border border-slate-900/10 bg-slate-900 px-3 py-1.5 text-sm font-semibold text-white shadow transition hover:bg-slate-800 disabled:opacity-70"
                    >
                      {editSaving ? <SpinnerIcon className="h-4 w-4 animate-spin" /> : null}
                      {editSaving ? "Saving…" : "Save changes"}
                    </button>
                  </>
                ) : (
                  <button
                    onClick={() => {
                      setEditValues(mapRowToEditValues(active));
                      setEditError(null);
                      setEditing(true);
                    }}
                    disabled={deleting || saving}
                    className="rounded-2xl border border-slate-200 bg-white px-3 py-1.5 text-sm shadow-sm transition hover:bg-slate-100 disabled:opacity-60"
                  >
                    Edit
                  </button>
                )}
                <button
                  onClick={handleDelete}
                  disabled={deleting || editSaving || saving}
                  className="inline-flex items-center gap-2 rounded-2xl border border-rose-200 bg-rose-50 px-3 py-1.5 text-sm font-medium text-rose-700 shadow-sm transition hover:bg-rose-100 disabled:opacity-60"
                >
                  {deleting ? <SpinnerIcon className="h-4 w-4 animate-spin" /> : <TrashIcon className="h-4 w-4" />}
                  {deleting ? "Deleting…" : "Delete"}
                </button>
                <button
                  onClick={closeDrawer}
                  disabled={editSaving || deleting}
                  className="rounded-2xl border border-slate-200 bg-white px-3 py-1.5 text-sm shadow-sm transition hover:bg-slate-100 disabled:opacity-60"
                >
                  Close
                </button>
              </div>
            </div>

            {deleteError && (
              <div className="mb-4 rounded-2xl border border-rose-200 bg-rose-50/80 p-3 text-rose-800">
                <p className="text-sm">{deleteError}</p>
              </div>
            )}

            <section className="space-y-1">
              <p className="text-sm text-slate-500">Reference ID</p>
              <p className="font-mono text-sm">{active.id}</p>
            </section>

            {editing ? (
              <>
                <section className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div>
                    <label className="mb-2 block text-sm font-medium text-slate-700">Student name</label>
                    <input
                      type="text"
                      value={editValues.student_name}
                      onChange={(e) => setEditValues((prev) => ({ ...prev, student_name: e.target.value }))}
                      className="block w-full rounded-2xl border border-slate-300/70 bg-white/70 px-4 py-2.5 text-sm text-slate-900 shadow-sm outline-none transition focus:border-slate-900/40 focus:ring-4 focus:ring-slate-900/10"
                    />
                  </div>
                  <div>
                    <label className="mb-2 block text-sm font-medium text-slate-700">Year group</label>
                    <select
                      value={editValues.student_yg}
                      onChange={(e) => setEditValues((prev) => ({ ...prev, student_yg: e.target.value }))}
                      className="block w-full rounded-2xl border border-slate-300/70 bg-white/70 px-4 py-2.5 text-sm text-slate-900 shadow-sm outline-none transition focus:border-slate-900/40 focus:ring-4 focus:ring-slate-900/10"
                    >
                      <option value="">Select year</option>
                      {Array.from({ length: 13 }, (_, i) => i + 1).map((n) => (
                        <option key={n} value={String(n)}>
                          Y{n}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="mb-2 block text-sm font-medium text-slate-700">Transfer date</label>
                    <input
                      type="date"
                      value={editValues.date_of_transfer}
                      onChange={(e) => setEditValues((prev) => ({ ...prev, date_of_transfer: e.target.value }))}
                      className="block w-full rounded-2xl border border-slate-300/70 bg-white/70 px-4 py-2.5 text-sm text-slate-900 shadow-sm outline-none transition focus:border-slate-900/40 focus:ring-4 focus:ring-slate-900/10"
                    />
                  </div>
                  <div>
                    <label className="mb-2 block text-sm font-medium text-slate-700">Requesting school</label>
                    <input
                      type="text"
                      value={editValues.school_requesting}
                      onChange={(e) => setEditValues((prev) => ({ ...prev, school_requesting: e.target.value }))}
                      className="block w-full rounded-2xl border border-slate-300/70 bg-white/70 px-4 py-2.5 text-sm text-slate-900 shadow-sm outline-none transition focus:border-slate-900/40 focus:ring-4 focus:ring-slate-900/10"
                    />
                  </div>
                </section>
                <section className="mt-4">
                  <label className="mb-2 block text-sm font-medium text-slate-700">Notes</label>
                  <textarea
                    value={editValues.notes}
                    onChange={(e) => setEditValues((prev) => ({ ...prev, notes: e.target.value }))}
                    rows={5}
                    className="block w-full resize-y rounded-2xl border border-slate-300/70 bg-white/70 px-4 py-2.5 text-sm text-slate-900 shadow-sm outline-none transition focus:border-slate-900/40 focus:ring-4 focus:ring-slate-900/10"
                    placeholder="Additional context for the receiving school"
                  />
                </section>
                <section className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div>
                    <label className="mb-2 block text-sm font-medium text-slate-700">Parent/carer name</label>
                    <input
                      type="text"
                      value={editValues.parent_name}
                      onChange={(e) => setEditValues((prev) => ({ ...prev, parent_name: e.target.value }))}
                      className="block w-full rounded-2xl border border-slate-300/70 bg-white/70 px-4 py-2.5 text-sm text-slate-900 shadow-sm outline-none transition focus:border-slate-900/40 focus:ring-4 focus:ring-slate-900/10"
                    />
                  </div>
                  <div>
                    <label className="mb-2 block text-sm font-medium text-slate-700">Parent/carer phone</label>
                    <input
                      type="text"
                      value={editValues.parent_phone}
                      onChange={(e) => setEditValues((prev) => ({ ...prev, parent_phone: e.target.value }))}
                      className="block w-full rounded-2xl border border-slate-300/70 bg-white/70 px-4 py-2.5 text-sm text-slate-900 shadow-sm outline-none transition focus:border-slate-900/40 focus:ring-4 focus:ring-slate-900/10"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="mb-2 block text-sm font-medium text-slate-700">Parent/carer email</label>
                    <input
                      type="email"
                      value={editValues.parent_email}
                      onChange={(e) => setEditValues((prev) => ({ ...prev, parent_email: e.target.value }))}
                      className="block w-full rounded-2xl border border-slate-300/70 bg-white/70 px-4 py-2.5 text-sm text-slate-900 shadow-sm outline-none transition focus:border-slate-900/40 focus:ring-4 focus:ring-slate-900/10"
                    />
                  </div>
                </section>
                {editError && (
                  <div className="mt-4 rounded-2xl border border-rose-200 bg-rose-50/80 p-3 text-rose-800">
                    <p className="text-sm">{editError}</p>
                  </div>
                )}
              </>
            ) : (
              <>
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
              </>
            )}

            <section className="mt-6 rounded-2xl border border-slate-200 bg-slate-50/70 p-4 shadow-sm shadow-slate-900/5">
              <div>
                <p className="text-sm font-semibold text-slate-700">Registration</p>
                <p className="text-xs text-slate-500">Take the register using a present check mark or an O code for not present.</p>
              </div>
              <div className="mt-4 rounded-2xl border border-slate-200 bg-white/80 p-4 shadow-sm">
                <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                  <div>
                    <p className="text-sm font-medium text-slate-700">Attendance mark</p>
                    <p className="text-xs text-slate-500">{describeAttended(active.attended)}</p>
                  </div>
                  <div className={`grid grid-cols-2 gap-2 ${attendedSaving ? "opacity-70" : ""}`}>
                    <button
                      type="button"
                      onClick={() => handleAttendedToggle(true)}
                      disabled={attendedSaving || deleting || saving || editSaving}
                      className={`rounded-2xl border px-4 py-3 text-sm font-semibold shadow-sm transition ${
                        active.attended === true
                          ? "border-emerald-300 bg-emerald-100 text-emerald-900"
                          : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
                      }`}
                    >
                      ✓ Present
                    </button>
                    <button
                      type="button"
                      onClick={() => handleAttendedToggle(false)}
                      disabled={attendedSaving || deleting || saving || editSaving}
                      className={`rounded-2xl border px-4 py-3 text-sm font-semibold shadow-sm transition ${
                        active.attended === false
                          ? "border-amber-300 bg-amber-100 text-amber-900"
                          : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
                      }`}
                    >
                      O Not present
                    </button>
                  </div>
                </div>
                {attendedError && (
                  <p className="mt-3 text-xs text-rose-600">{attendedError}</p>
                )}
              </div>

              <div className="mt-4 rounded-2xl border border-slate-200 bg-white/80 p-4 shadow-sm">
                <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                  <div>
                    <p className="text-sm font-medium text-slate-700">Success</p>
                    <p className="text-xs text-slate-500">{describeSuccessful(active.successful)}</p>
                  </div>
                  <div className={`grid grid-cols-2 gap-2 ${successfulSaving ? "opacity-70" : ""}`}>
                    <button
                      type="button"
                      onClick={() => handleSuccessfulToggle(true)}
                      disabled={successfulSaving || deleting || saving || editSaving}
                      className={`rounded-2xl border px-4 py-3 text-sm font-semibold shadow-sm transition ${
                        active.successful === true
                          ? "border-emerald-300 bg-emerald-100 text-emerald-900"
                          : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
                      }`}
                    >
                      ✓ Successful
                    </button>
                    <button
                      type="button"
                      onClick={() => handleSuccessfulToggle(false)}
                      disabled={successfulSaving || deleting || saving || editSaving}
                      className={`rounded-2xl border px-4 py-3 text-sm font-semibold shadow-sm transition ${
                        active.successful === false
                          ? "border-amber-300 bg-amber-100 text-amber-900"
                          : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
                      }`}
                    >
                      O Not successful
                    </button>
                  </div>
                </div>

                <div className={`mt-4 rounded-2xl border border-slate-200 bg-slate-50/80 p-4 ${successCommentSaving ? "opacity-70" : ""}`}>
                  <div className="flex items-start gap-3">
                    <InfoIcon className="mt-0.5 h-5 w-5 text-slate-500" />
                    <div className="min-w-0 flex-1">
                      <label className="mb-2 block text-sm font-medium text-slate-700">Outcome information</label>
                      <textarea
                        value={successComment}
                        onChange={(e) => setSuccessComment(e.target.value)}
                        rows={4}
                        placeholder="Add notes about why the transfer was or was not successful."
                        disabled={successCommentSaving || deleting || saving || editSaving}
                        className="block w-full resize-y rounded-2xl border border-slate-300/70 bg-white px-4 py-2.5 text-sm text-slate-900 placeholder-slate-400 shadow-sm outline-none transition focus:border-slate-900/40 focus:ring-4 focus:ring-slate-900/10 disabled:opacity-60"
                      />
                      <div className="mt-3 flex justify-end">
                        <button
                          type="button"
                          onClick={handleSuccessCommentSave}
                          disabled={successCommentSaving || deleting || saving || editSaving}
                          className="inline-flex items-center gap-2 rounded-2xl border border-slate-900/10 bg-slate-900 px-4 py-2 text-sm font-semibold text-white shadow-sm transition hover:bg-slate-800 disabled:opacity-60"
                        >
                          {successCommentSaving ? <SpinnerIcon className="h-4 w-4 animate-spin" /> : null}
                          {successCommentSaving ? "Saving…" : "Save outcome notes"}
                        </button>
                      </div>
                    </div>
                  </div>
                </div>

                {successfulError && (
                  <p className="mt-3 text-xs text-rose-600">{successfulError}</p>
                )}
              </div>
              <p className="mt-3 text-xs text-slate-500">These marks and notes are saved to the shared record for staff reviewing the student.</p>
            </section>

            <hr className="my-6 border-slate-200" />

            <section className="mb-6 rounded-2xl border border-slate-200 bg-slate-50/70 p-4 shadow-sm shadow-slate-900/5">
              <p className="text-sm text-slate-500">Workflow stage</p>
              <p className="mt-1 text-[15px] font-medium text-slate-800">{formatWorkflowStage(active)}</p>
            </section>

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
                  <select
                    value={respondingSchool}
                    onChange={(e) => setRespondingSchool(e.target.value)}
                    disabled={saving || editSaving || deleting}
                    className="block w-full rounded-2xl border border-slate-300/70 bg-white/70 px-4 py-2.5 text-sm text-slate-900 shadow-sm outline-none backdrop-blur transition focus:border-slate-900/40 focus:ring-4 focus:ring-slate-900/10 disabled:opacity-60"
                  >
                    <option value="">Select a school</option>
                    {RESPONDING_SCHOOL_OPTIONS.map((opt) => (
                      <option key={opt} value={opt}>
                        {opt}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="mb-2 block text-sm font-medium text-slate-700">Response notes (optional)</label>
                  <textarea value={responseNotes} onChange={(e) => setResponseNotes(e.target.value)} rows={5} placeholder="Capacity, safeguarding arrangements, contact person…" disabled={saving || editSaving || deleting} className="block w-full resize-y rounded-2xl border border-slate-300/70 bg-white/70 px-4 py-2.5 text-slate-900 placeholder-slate-400 shadow-sm outline-none backdrop-blur transition focus:border-slate-900/40 focus:ring-4 focus:ring-slate-900/10 disabled:opacity-60" />
                </div>

                {saveError && (<div className="rounded-2xl border border-rose-200 bg-rose-50/80 p-3 text-rose-800"><p className="text-sm">{saveError}</p></div>)}

                <div className="flex flex-wrap items-center justify-end gap-3">
                  <button onClick={handleReject} disabled={saving || editSaving || deleting || editing} className="inline-flex items-center gap-2 rounded-2xl border border-rose-200 bg-rose-600/90 px-5 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-rose-600 disabled:opacity-60"><XIcon className="h-4 w-4" /> Reject</button>
                  <button onClick={handleAccept} disabled={saving || editSaving || deleting || editing} className="inline-flex items-center gap-2 rounded-2xl border border-emerald-200 bg-emerald-600/90 px-5 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-emerald-600 disabled:opacity-60">{saving ? <SpinnerIcon className="h-4 w-4 animate-spin" /> : <CheckIcon className="h-4 w-4" />} {saving ? "Saving…" : "Accept"}</button>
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

function EmptyState({ onRefresh, message = "No transfer requests match your filters." }) {
  return (
    <div className="rounded-3xl border border-slate-200/80 bg-white/70 p-10 text-center shadow-sm shadow-slate-900/5">
      <InboxIcon className="mx-auto h-6 w-6 text-slate-400" />
      <p className="mt-2 text-sm text-slate-600">{message}</p>
      <div className="mt-4">
        <button onClick={onRefresh} className="rounded-2xl border border-slate-200 bg-white px-4 py-2 text-sm shadow-sm">Refresh</button>
      </div>
    </div>
  );
}

function TransferSection({ id, title, dateLabel, rows, tone, onOpen }) {
  const toneClass =
    tone === "emerald"
      ? "border-emerald-200 bg-emerald-50/60"
      : tone === "amber"
        ? "border-amber-200 bg-amber-50/60"
        : "border-slate-200 bg-white/80";

  return (
    <section id={id} className={`rounded-3xl border p-4 shadow-sm shadow-slate-900/5 sm:p-6 ${toneClass}`}>
      <div className="mb-4 flex flex-wrap items-end justify-between gap-2">
        <div>
          <h2 className="text-lg font-semibold text-slate-900">{title}</h2>
          <p className="text-sm text-slate-600">{dateLabel}</p>
        </div>
        <p className="text-sm font-medium text-slate-600">
          {rows.length} student{rows.length === 1 ? "" : "s"}
        </p>
      </div>

      {rows.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-200 bg-white/70 p-6 text-sm text-slate-500">
          No students in this section.
        </div>
      ) : (
        <div className="space-y-4">
          {rows.map((row) => (
            <TransferCard key={row.id} row={row} onOpen={onOpen} />
          ))}
        </div>
      )}
    </section>
  );
}

function TransferCard({ row, onOpen }) {
  return (
    <article className={`rounded-3xl border p-4 shadow-sm shadow-slate-900/5 backdrop-blur-xl sm:p-6 ${statusCardClass(row.status)}`}>
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="text-lg font-semibold tracking-tight">
              {row.student_name} <span className="text-slate-400">• Y{row.student_yg}</span>
            </h3>
            <StatusBadge status={row.status} />
            {submittedAfter4pm(row.created_at) && (
              <span className="rounded-full border border-amber-200 bg-amber-50 px-2 py-0.5 text-[11px] font-medium text-amber-800">
                after 16:00
              </span>
            )}
          </div>
          <p className="text-sm text-slate-600">
            Requesting: <span className="font-medium text-slate-800">{row.school_requesting}</span> · Transfer date: {formatDate(row.date_of_transfer)}
          </p>
          {row.notes && <p className="text-sm text-slate-600 line-clamp-2">{row.notes}</p>}
          {row.parent_name || row.parent_phone || row.parent_email ? (
            <p className="text-xs text-slate-500">
              Parent: {row.parent_name || "—"} {row.parent_phone ? `• ${row.parent_phone}` : ""} {row.parent_email ? `• ${row.parent_email}` : ""}
            </p>
          ) : null}
          <p className="text-xs text-slate-500">
            Registration: {describeAttended(row.attended)} · Outcome: {describeSuccessful(row.successful)}
          </p>
          <p className="text-xs text-slate-500">Workflow: {formatWorkflowStage(row)}</p>
          {row.success_comment && <p className="text-xs text-slate-500">Outcome notes: {row.success_comment}</p>}
          {row.date_time_accepted && row.status === "accepted" && (
            <p className="text-xs text-emerald-700">
              Accepted by {row.accepting_school} on {formatDateTime(row.date_time_accepted)}
            </p>
          )}
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={() => onOpen(row)}
            className="inline-flex items-center gap-2 rounded-2xl border border-slate-900/10 bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white shadow-md shadow-slate-900/10 transition active:scale-[0.99]"
          >
            <EyeIcon className="h-4 w-4" /> View
          </button>
        </div>
      </div>
    </article>
  );
}

// --- Helpers ---
function createEmptyEditValues() {
  return {
    student_name: "",
    student_yg: "",
    date_of_transfer: "",
    school_requesting: "",
    notes: "",
    parent_name: "",
    parent_phone: "",
    parent_email: "",
  };
}

function mapRowToEditValues(row) {
  if (!row) return createEmptyEditValues();
  return {
    student_name: row.student_name || "",
    student_yg: row.student_yg !== undefined && row.student_yg !== null ? String(row.student_yg) : "",
    date_of_transfer: row.date_of_transfer || "",
    school_requesting: row.school_requesting || "",
    notes: row.notes || "",
    parent_name: row.parent_name || "",
    parent_phone: row.parent_phone || "",
    parent_email: row.parent_email || "",
  };
}

function canonicalRespondingSchool(name) {
  const t = (name || "").toLowerCase();
  if (!t) return "";
  if (t.includes("brune")) return "KGA Brune Park";
  if (t.includes("bay") && t.includes("house")) return "KGA Bay House";
  return "";
}

function getLocalDateKey(offsetDays = 0) {
  const date = new Date();
  date.setHours(12, 0, 0, 0);
  date.setDate(date.getDate() + offsetDays);
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function describeAttended(value) {
  if (value === true) return "✓ Present";
  if (value === false) return "O Not present";
  return "Not recorded";
}

function describeSuccessful(value) {
  if (value === true) return "✓ Successful";
  if (value === false) return "O Not successful";
  return "Not recorded";
}

function formatWorkflowStage(row) {
  const stage = deriveWorkflowStage(row);
  const labels = {
    submitted: "Submitted",
    accepted: "Accepted",
    rejected: "Rejected",
    arrived: "Arrived",
    completed_successful: "Completed successfully",
    completed_unsuccessful: "Completed not successful",
    cancelled: "Cancelled",
  };

  return labels[stage] || "Submitted";
}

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
function TrashIcon(props) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" {...props}>
      <path d="M3 6h18" />
      <path d="M8 6V4h8v2" />
      <path d="M6 6l1 14a2 2 0 0 0 2 2h6a2 2 0 0 0 2-2l1-14" />
      <path d="M10 11v6" />
      <path d="M14 11v6" />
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
function InfoIcon(props) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" {...props}>
      <circle cx="12" cy="12" r="9" />
      <path d="M12 10v6" />
      <path d="M12 7h.01" />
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
