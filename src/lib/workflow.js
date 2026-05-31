export const WORKFLOW_STAGE = {
  SUBMITTED: "submitted",
  ACCEPTED: "accepted",
  REJECTED: "rejected",
  ARRIVED: "arrived",
  COMPLETED_SUCCESSFUL: "completed_successful",
  COMPLETED_UNSUCCESSFUL: "completed_unsuccessful",
  CANCELLED: "cancelled",
};

export function deriveWorkflowStage(record = {}) {
  const explicit = normalizeStage(record.workflow_stage);
  if (explicit) return explicit;

  const successful = normalizeBoolean(record.successful);
  if (successful === true) return WORKFLOW_STAGE.COMPLETED_SUCCESSFUL;
  if (successful === false) return WORKFLOW_STAGE.COMPLETED_UNSUCCESSFUL;

  if (normalizeBoolean(record.attended) === true) return WORKFLOW_STAGE.ARRIVED;

  const status = String(record.status || record.response_status || "").trim().toLowerCase();
  if (status === "accepted") return WORKFLOW_STAGE.ACCEPTED;
  if (status === "rejected") return WORKFLOW_STAGE.REJECTED;
  if (status === "cancelled" || status === "canceled") return WORKFLOW_STAGE.CANCELLED;

  return WORKFLOW_STAGE.SUBMITTED;
}

export function buildStatusUpdate(targetStatus) {
  if (targetStatus === "accepted") {
    return {
      status: "accepted",
      workflow_stage: WORKFLOW_STAGE.ACCEPTED,
      date_time_accepted: new Date().toISOString(),
    };
  }

  if (targetStatus === "rejected") {
    return {
      status: "rejected",
      workflow_stage: WORKFLOW_STAGE.REJECTED,
      date_time_accepted: null,
      attended: null,
      successful: null,
      date_time_attended: null,
      date_time_successful: null,
    };
  }

  return {
    status: targetStatus,
    workflow_stage: deriveWorkflowStage({ status: targetStatus }),
  };
}

export function buildAttendedUpdate(record, attended) {
  const update = {
    attended,
    date_time_attended: attended ? new Date().toISOString() : null,
  };

  if (attended) {
    update.workflow_stage = WORKFLOW_STAGE.ARRIVED;
    return update;
  }

  const successful = normalizeBoolean(record.successful);
  update.workflow_stage =
    successful === true
      ? WORKFLOW_STAGE.COMPLETED_SUCCESSFUL
      : successful === false
        ? WORKFLOW_STAGE.COMPLETED_UNSUCCESSFUL
        : record.status === "rejected"
          ? WORKFLOW_STAGE.REJECTED
          : WORKFLOW_STAGE.ACCEPTED;

  return update;
}

export function buildSuccessfulUpdate(record, successful) {
  const update = {
    successful,
    date_time_successful: new Date().toISOString(),
  };

  update.workflow_stage = successful
    ? WORKFLOW_STAGE.COMPLETED_SUCCESSFUL
    : WORKFLOW_STAGE.COMPLETED_UNSUCCESSFUL;

  if (normalizeBoolean(record.attended) !== true && !record.date_time_attended) {
    update.attended = record.attended ?? null;
  }

  return update;
}

export function normalizeStage(value) {
  const normalized = String(value || "").trim().toLowerCase().replace(/[\s-]+/g, "_");
  const validStages = new Set(Object.values(WORKFLOW_STAGE));
  return validStages.has(normalized) ? normalized : "";
}

function normalizeBoolean(value) {
  if (value === true || value === false) return value;
  if (value === null || value === undefined) return null;

  const normalized = String(value).trim().toLowerCase();
  if (["true", "1", "yes", "y"].includes(normalized)) return true;
  if (["false", "0", "no", "n"].includes(normalized)) return false;
  return null;
}
