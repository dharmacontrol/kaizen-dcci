export interface EffectivePermissions {
  canViewDashboard: boolean;
  canViewSuggestions: boolean;
  canCreateSuggestions: boolean;
  canManageSuggestions: boolean;
  canDeleteSuggestions: boolean;
  canManageAllDepartments: boolean;
  canManageSystem: boolean;
  canManageNews: boolean;
  canViewTerms: boolean;
}

export interface AuthorizedActor {
  userId: string;
  departmentId: string;
  roleName: string;
  permissions: EffectivePermissions;
}

export function resolveEffectivePermissions(
  raw?: Partial<EffectivePermissions> | null
): EffectivePermissions {
  return {
    canViewDashboard: Boolean(raw?.canViewDashboard),
    canViewSuggestions: Boolean(raw?.canViewSuggestions),
    canCreateSuggestions: Boolean(raw?.canCreateSuggestions),
    canManageSuggestions: Boolean(raw?.canManageSuggestions),
    canDeleteSuggestions: Boolean(raw?.canDeleteSuggestions),
    canManageAllDepartments:
      raw?.canManageAllDepartments ?? Boolean(raw?.canManageSystem),
    canManageSystem: Boolean(raw?.canManageSystem),
    canManageNews: Boolean(raw?.canManageNews),
    canViewTerms: Boolean(raw?.canViewTerms),
  };
}

export function extractId(value: any): string {
  if (value == null) return "";
  if (typeof value === "string") return value;
  if (typeof value === "object") {
    if ("_id" in value && value._id != null) {
      return extractId(value._id);
    }
    if (typeof value.toString === "function") {
      const str = value.toString();
      return str === "[object Object]" ? "" : str;
    }
  }
  return String(value);
}

export function canAccessSuggestion(
  actor: AuthorizedActor,
  suggestion: { status?: string; author?: any; department?: any }
): boolean {
  const isAuthor =
    Boolean(actor.userId) && extractId(suggestion.author) === actor.userId;

  if (suggestion.status === "Draft") {
    return isAuthor;
  }
  if (!actor.permissions.canManageSuggestions) {
    return isAuthor;
  }
  if (actor.permissions.canManageAllDepartments) {
    return true;
  }
  return (
    isAuthor ||
    (Boolean(actor.departmentId) &&
      extractId(suggestion.department) === actor.departmentId)
  );
}

export function canReviewSuggestion(
  actor: AuthorizedActor,
  suggestion: { department?: any }
): boolean {
  if (!actor.permissions.canManageSuggestions) {
    return false;
  }
  if (actor.permissions.canManageAllDepartments) {
    return true;
  }
  return (
    Boolean(actor.departmentId) &&
    extractId(suggestion.department) === actor.departmentId
  );
}

export function validateReviewStatusTransition(
  actor: AuthorizedActor,
  suggestion: { status?: string; author?: any; department?: any }
): { ok: true } | { ok: false; status: 400 | 403; error: string } {
  if (suggestion.status === "Draft") {
    if (!canAccessSuggestion(actor, suggestion)) {
      return { ok: false, status: 403, error: "Forbidden" };
    }
    return {
      ok: false,
      status: 400,
      error: "Draft tidak dapat dinilai sebelum diajukan.",
    };
  }

  if (!canReviewSuggestion(actor, suggestion)) {
    return {
      ok: false,
      status: 403,
      error: "Anda hanya dapat menilai suggestion dari departemen Anda sendiri.",
    };
  }

  if (suggestion.status !== "Pending") {
    return {
      ok: false,
      status: 400,
      error: "Suggestion sudah diproses atau belum siap dinilai (status bukan Pending).",
    };
  }

  return { ok: true };
}

export function buildSuggestionVisibilityQuery(
  actor: AuthorizedActor
): Record<string, any> {
  if (!actor.permissions.canManageSuggestions) {
    return { author: actor.userId };
  }
  if (actor.permissions.canManageAllDepartments) {
    return { $or: [{ status: { $ne: "Draft" } }, { author: actor.userId }] };
  }
  if (!actor.departmentId) {
    return { author: actor.userId };
  }
  return {
    $or: [
      { status: { $ne: "Draft" }, department: actor.departmentId },
      { author: actor.userId },
    ],
  };
}

export function shouldNotifyManagerForDepartment(
  manager: { department?: any; permissions?: Partial<EffectivePermissions> },
  suggestionDepartmentId: string
): boolean {
  const perms = resolveEffectivePermissions(manager.permissions);
  if (!perms.canManageSuggestions) {
    return false;
  }
  if (perms.canManageAllDepartments) {
    return true;
  }
  return (
    Boolean(suggestionDepartmentId) &&
    extractId(manager.department) === suggestionDepartmentId
  );
}

export function validateReviewDecisionPayload(body: {
  status?: string;
  reviewNote?: string;
  assessment?: { notes?: string };
}):
  | { ok: true; status: "Approved" | "Rejected" | "Revision"; normalizedNote: string }
  | { ok: false; error: string } {
  const status = body?.status;
  if (status !== "Approved" && status !== "Rejected" && status !== "Revision") {
    return { ok: false, error: "Invalid review decision status" };
  }

  const rawNote =
    typeof body?.reviewNote === "string" && body.reviewNote.trim().length > 0
      ? body.reviewNote
      : typeof body?.assessment?.notes === "string"
        ? body.assessment.notes
        : body?.reviewNote ?? "";
  const normalizedNote = typeof rawNote === "string" ? rawNote.trim() : "";

  if ((status === "Rejected" || status === "Revision") && !normalizedNote) {
    return {
      ok: false,
      error: "Review note is required when status is Rejected or Revision",
    };
  }

  return { ok: true, status, normalizedNote };
}
