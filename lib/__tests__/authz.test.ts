import test from "node:test";
import assert from "node:assert/strict";
import {
  resolveEffectivePermissions,
  canAccessSuggestion,
  canReviewSuggestion,
  buildSuggestionVisibilityQuery,
  validateReviewDecisionPayload,
  shouldNotifyManagerForDepartment,
  type AuthorizedActor,
} from "../authzHelpers.ts";

const makeActor = (overrides: Partial<AuthorizedActor> = {}): AuthorizedActor => ({
  userId: "u1",
  departmentId: "deptA",
  roleName: "Reviewer",
  permissions: resolveEffectivePermissions({
    canViewDashboard: true,
    canViewSuggestions: true,
    canCreateSuggestions: true,
    canManageSuggestions: true,
    canManageAllDepartments: false,
  }),
  ...overrides,
});

test("resolveEffectivePermissions falls back canManageAllDepartments to canManageSystem only when undefined", () => {
  assert.equal(resolveEffectivePermissions({ canManageSystem: true }).canManageAllDepartments, true);
  assert.equal(resolveEffectivePermissions({ canManageSystem: true, canManageAllDepartments: false }).canManageAllDepartments, false);
  assert.equal(resolveEffectivePermissions({ canManageSuggestions: true }).canManageAllDepartments, false);
});

test("Proposer strict visibility: only own suggestions", () => {
  const proposer = makeActor({
    roleName: "Proposer",
    permissions: resolveEffectivePermissions({ canViewSuggestions: true, canCreateSuggestions: true }),
  });
  assert.equal(canAccessSuggestion(proposer, { status: "Pending", author: "u1", department: "deptA" }), true);
  assert.equal(canAccessSuggestion(proposer, { status: "Approved", author: "u2", department: "deptA" }), false);
  assert.deepEqual(buildSuggestionVisibilityQuery(proposer), { author: "u1" });
});

test("Dept Reviewer visibility and review authority are strictly scoped to own department", () => {
  const reviewer = makeActor();
  assert.equal(canAccessSuggestion(reviewer, { status: "Draft", author: "u2", department: "deptA" }), false);
  assert.equal(canAccessSuggestion(reviewer, { status: "Pending", author: "u2", department: "deptA" }), true);
  assert.equal(canAccessSuggestion(reviewer, { status: "Pending", author: "u2", department: "deptB" }), false);
  assert.equal(canAccessSuggestion(reviewer, { status: "Pending", author: "u1", department: "deptB" }), true);
  assert.equal(canReviewSuggestion(reviewer, { department: "deptA" }), true);
  assert.equal(canReviewSuggestion(reviewer, { department: "deptB" }), false);
});

test("Admin with canManageAllDepartments can access and review any non-draft department", () => {
  const admin = makeActor({
    roleName: "Admin SS",
    permissions: resolveEffectivePermissions({ canManageSuggestions: true, canManageAllDepartments: true }),
  });
  assert.equal(canAccessSuggestion(admin, { status: "Pending", author: "u2", department: "deptB" }), true);
  assert.equal(canAccessSuggestion(admin, { status: "Draft", author: "u2", department: "deptB" }), false);
  assert.equal(canReviewSuggestion(admin, { department: "deptB" }), true);
});

test("validateReviewDecisionPayload requires non-whitespace reviewNote for Rejected and Revision", () => {
  assert.equal(validateReviewDecisionPayload({ status: "Rejected", reviewNote: "   " }).ok, false);
  assert.equal(validateReviewDecisionPayload({ status: "Revision", reviewNote: "" }).ok, false);
  assert.deepEqual(
    validateReviewDecisionPayload({ status: "Revision", reviewNote: "  Lengkapi data biaya  " }),
    { ok: true, status: "Revision", normalizedNote: "Lengkapi data biaya" }
  );
  assert.deepEqual(
    validateReviewDecisionPayload({ status: "Approved", assessment: { notes: " Bagus sekali " } }),
    { ok: true, status: "Approved", normalizedNote: "Bagus sekali" }
  );
});

test("shouldNotifyManagerForDepartment filters by canManageSuggestions, cross-dept permission, and department match", () => {
  assert.equal(
    shouldNotifyManagerForDepartment(
      { department: "deptB", permissions: { canManageSuggestions: true, canManageAllDepartments: true } },
      "deptA"
    ),
    true
  );
  assert.equal(
    shouldNotifyManagerForDepartment(
      { department: "deptB", permissions: { canManageSuggestions: true, canManageSystem: true } },
      "deptA"
    ),
    true
  );
  assert.equal(
    shouldNotifyManagerForDepartment(
      { department: { toString: () => "deptA" }, permissions: { canManageSuggestions: true, canManageAllDepartments: false } },
      "deptA"
    ),
    true
  );
  assert.equal(
    shouldNotifyManagerForDepartment(
      { department: "deptB", permissions: { canManageSuggestions: true, canManageAllDepartments: false } },
      "deptA"
    ),
    false
  );
  assert.equal(
    shouldNotifyManagerForDepartment(
      { department: "deptA", permissions: { canManageSuggestions: false, canManageAllDepartments: true } },
      "deptA"
    ),
    false
  );
});

test("canAccessSuggestion for similar matches (canOpen check)", () => {
  const proposer = makeActor({
    userId: "u1",
    departmentId: "deptA",
    roleName: "Proposer",
    permissions: resolveEffectivePermissions({ canViewSuggestions: true, canCreateSuggestions: true }),
  });
  const reviewer = makeActor({
    userId: "r1",
    departmentId: "deptA",
    roleName: "Reviewer",
    permissions: resolveEffectivePermissions({ canManageSuggestions: true, canManageAllDepartments: false }),
  });

  assert.equal(
    canAccessSuggestion(proposer, { status: "Pending", author: "u2", department: "deptA" }),
    false
  );
  assert.equal(
    canAccessSuggestion(proposer, { status: "Pending", author: "u1", department: "deptA" }),
    true
  );
  assert.equal(
    canAccessSuggestion(reviewer, { status: "Pending", author: "u2", department: "deptA" }),
    true
  );
});
